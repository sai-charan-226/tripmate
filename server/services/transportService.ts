import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { LocationPoint, RoadRouteInfo } from '../../src/types/travel.ts';
import {
  GEMINI_TEXT_MODEL,
  isGroundingInCooldown,
  isQuotaOrRateLimitError,
  markGroundingCooldown,
} from './llmService.ts';

export interface GroundTransitSnippet {
  title: string;
  url: string;
  snippet: string;
  provider: 'tavily' | 'google_search';
}

function formatDurationMinutes(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins} min`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function haversineKm(a: LocationPoint, b: LocationPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export async function fetchOsrmRoadRoute(
  origin: LocationPoint,
  destination: LocationPoint,
): Promise<RoadRouteInfo> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?overview=false`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const payload = (await res.json()) as {
        code?: string;
        routes?: Array<{ distance?: number; duration?: number }>;
      };
      const route = payload.routes?.[0];
      if (payload.code === 'Ok' && route?.distance && route?.duration) {
        const distanceKm = Math.round(route.distance / 1000);
        const durationMinutes = Math.round(route.duration / 60);
        return {
          distanceKm,
          durationMinutes,
          durationLabel: formatDurationMinutes(durationMinutes),
          provider: 'OSRM Live Routing',
          isLiveVerified: true,
        };
      }
    }
  } catch {
    // Fall back to Haversine below
  }

  const straightKm = haversineKm(origin, destination);
  const estDriveMins = Math.round((straightKm * 1.2) / 55 * 60);
  return {
    distanceKm: straightKm,
    durationMinutes: estDriveMins,
    durationLabel: `~${formatDurationMinutes(estDriveMins)} (air/sea/straight corridor)`,
    provider: 'Haversine Estimate',
    isLiveVerified: false,
  };
}

export async function researchMultiModalTransit(
  startingLocation: string,
  destination: string,
): Promise<GroundTransitSnippet[]> {
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();

  if (tavilyKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          api_key: tavilyKey,
          query: `trains buses ferry transport from ${startingLocation} to ${destination} duration ticket price INR`,
          search_depth: 'basic',
          max_results: 5,
        }),
      });
      clearTimeout(timer);

      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; content?: string }>;
        };
        const snippets = (data.results ?? [])
          .filter((r) => r.url && r.title)
          .map((r) => ({
            title: r.title || `${startingLocation} to ${destination} transit`,
            url: r.url || '',
            snippet: (r.content || '').slice(0, 450),
            provider: 'tavily' as const,
          }));
        if (snippets.length > 0) return snippets;
      }
    } catch {
      // Fall back to Gemini search grounding
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY' || isGroundingInCooldown()) {
    return [];
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await Promise.race([
      ai.models.generateContent({
        model: GEMINI_TEXT_MODEL,
        contents: `What are the main train routes, intercity bus services, ferries (if coastal/island), and local transit options from ${startingLocation} to ${destination}? Include typical travel time and approximate INR ticket range.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Transit grounding timeout')), 8000);
      }),
    ]);

    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const results: GroundTransitSnippet[] = [];

    for (const chunk of chunks) {
      if (chunk.web?.uri) {
        results.push({
          title: chunk.web.title || `${startingLocation}–${destination} Transit`,
          url: chunk.web.uri,
          snippet: (response.text || '').slice(0, 450),
          provider: 'google_search',
        });
      }
    }

    if (results.length === 0 && response.text) {
      results.push({
        title: `Transit research for ${startingLocation} to ${destination}`,
        url: `https://www.google.com/maps/dir/${encodeURIComponent(
          startingLocation,
        )}/${encodeURIComponent(destination)}`,
        snippet: response.text.slice(0, 700),
        provider: 'google_search',
      });
    }

    return results.slice(0, 5);
  } catch (err) {
    if (isQuotaOrRateLimitError(err)) {
      markGroundingCooldown(180_000);
    }
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}
