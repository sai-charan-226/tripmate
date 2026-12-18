import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export type ActiveAiEngine = 'groq' | 'gemini' | 'demo';

export const GEMINI_TEXT_MODEL = 'gemini-4-hydrogen';

let geminiClient: GoogleGenAI | null = null;
let geminiCooldownUntil = 0;
let groundingCooldownUntil = 0;

export function isQuotaOrRateLimitError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { status?: unknown; code?: unknown; message?: unknown };
  };
  const text = [
    anyErr.status,
    anyErr.code,
    anyErr.message,
    anyErr.error?.status,
    anyErr.error?.code,
    anyErr.error?.message,
    String(err),
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v))
    .join(' ');

  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('quota') ||
    text.includes('rate limit') ||
    text.includes('Rate limit')
  );
}

export function isGeminiInCooldown(): boolean {
  return Date.now() < geminiCooldownUntil;
}

export function markGeminiCooldown(durationMs = 60_000): void {
  geminiCooldownUntil = Math.max(geminiCooldownUntil, Date.now() + durationMs);
}

export function isGroundingInCooldown(): boolean {
  return Date.now() < groundingCooldownUntil || isGeminiInCooldown();
}

export function markGroundingCooldown(durationMs = 180_000): void {
  groundingCooldownUntil = Math.max(
    groundingCooldownUntil,
    Date.now() + durationMs,
  );
}

function summarizeError(err: unknown): string {
  if (isQuotaOrRateLimitError(err)) {
    return '429 RESOURCE_EXHAUSTED (cooldown activated)';
  }
  if (err instanceof Error) {
    return err.message.slice(0, 140);
  }
  return String(err).slice(0, 140);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

export function getActiveAiEngine(): ActiveAiEngine {
  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 0) {
    return 'groq';
  }
  if (getGeminiClient()) {
    return 'gemini';
  }
  return 'demo';
}

function cleanJsonString(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
  }
  return trimmed;
}

function parseJsonSafely<T>(raw: string): T {
  const cleaned = cleanJsonString(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Model returned invalid JSON');
  }
}

async function callGroqJson<T>(
  systemPrompt: string,
  userPrompt: string,
): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Groq API error (${response.status}): ${text}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Groq returned empty content');
    }
    return parseJsonSafely<T>(content);
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiJson<T>(
  systemPrompt: string,
  userPrompt: string,
): Promise<T> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY not configured');
  }
  if (isGeminiInCooldown()) {
    throw new Error('Gemini API quota cooldown active');
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: GEMINI_TEXT_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction: `${systemPrompt}\nReturn ONLY valid JSON with no markdown wrappers.`,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Gemini structured call timeout')), 20000);
      }),
    ]);

    const text = response.text;
    if (!text) {
      throw new Error('Gemini returned empty response');
    }
    return parseJsonSafely<T>(text);
  } catch (err) {
    if (isQuotaOrRateLimitError(err)) {
      markGeminiCooldown(60_000);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function invokeStructuredAgent<T>(
  systemPrompt: string,
  userPrompt: string,
  maxRetries = 2,
): Promise<{ data: T; engine: 'groq' | 'gemini' }> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 0) {
      try {
        const data = await callGroqJson<T>(systemPrompt, userPrompt);
        return { data, engine: 'groq' };
      } catch (err) {
        lastError = err;
        console.info(`Groq attempt ${attempt + 1} skipped:`, summarizeError(err));
      }
    }

    if (getGeminiClient() && !isGeminiInCooldown()) {
      try {
        const data = await callGeminiJson<T>(systemPrompt, userPrompt);
        return { data, engine: 'gemini' };
      } catch (err) {
        lastError = err;
        console.info(`Gemini attempt ${attempt + 1} fallback:`, summarizeError(err));
        if (isQuotaOrRateLimitError(err)) {
          break;
        }
      }
    }

    if (attempt < maxRetries && !isGeminiInCooldown()) {
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('No AI provider succeeded');
}

async function searchHotelsViaGooglePlacesProxy(
  destination: string,
  travelStyle: string,
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const apiKey =
    [process.env.VITE_GOOGLE_MAPS_API_KEY, process.env.GOOGLE_MAPS_API_KEY]
      .map((k) => (k || '').trim())
      .find((k) => Boolean(k && k !== 'MY_GOOGLE_MAPS_API_KEY')) || '';
  if (!apiKey) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.displayName,places.formattedAddress,places.googleMapsUri,places.rating,places.editorialSummary',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify({
        textQuery: `${travelStyle} hotels and resorts in ${destination}`,
        languageCode: 'en',
        maxResultCount: 5,
      }),
    });
    if (!res.ok) return [];

    const payload = (await res.json()) as {
      places?: Array<{
        displayName?: { text?: string };
        formattedAddress?: string;
        googleMapsUri?: string;
        rating?: number;
        editorialSummary?: { text?: string };
      }>;
    };

    return (payload.places ?? [])
      .filter((p) => p.displayName?.text)
      .map((p) => ({
        title: p.displayName!.text!,
        url:
          p.googleMapsUri ||
          `https://www.google.com/travel/hotels?q=${encodeURIComponent(
            `${p.displayName!.text!} ${destination}`,
          )}`,
        snippet: [
          p.formattedAddress,
          p.rating ? `Rating ${p.rating}/5` : '',
          p.editorialSummary?.text,
        ]
          .filter(Boolean)
          .join(' · '),
      }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function invokeGroundedHotelSearch(
  destination: string,
  travelStyle: string,
  budgetInr: number,
  durationDays: number,
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const ai = getGeminiClient();

  if (ai && !isGroundingInCooldown()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: GEMINI_TEXT_MODEL,
          contents: `Find 5 real, well-reviewed hotels or resorts in ${destination} suitable for a ${travelStyle} style ${durationDays}-day trip with an overall trip budget of ₹${budgetInr} INR. Include approximate nightly tariff in INR if publicly listed and neighborhood location.`,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Grounded search timeout')), 8000);
        }),
      ]);

      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const results: Array<{ title: string; url: string; snippet: string }> = [];

      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          results.push({
            title: chunk.web.title || `${destination} Accommodation Source`,
            url: chunk.web.uri,
            snippet: response.text?.slice(0, 500) || '',
          });
        }
      }

      if (results.length === 0 && response.text) {
        results.push({
          title: `Search research summary for ${destination}`,
          url: `https://www.google.com/travel/hotels?q=${encodeURIComponent(destination + ' hotels')}`,
          snippet: response.text.slice(0, 900),
        });
      }

      if (results.length > 0) {
        return results.slice(0, 6);
      }
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        markGroundingCooldown(180_000);
      }
      console.info('Grounded hotel search switched to Places fallback:', summarizeError(err));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Reliable non-429 fallback using Google Places API (New) Text Search proxy
  return searchHotelsViaGooglePlacesProxy(destination, travelStyle);
}

export async function invokeChatbot(
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; message: string }>,
  userMessage: string,
  tripContext?: string,
): Promise<{ reply: string; engine: ActiveAiEngine }> {
  const contextPrompt = tripContext
    ? `Active Trip Context:\n${tripContext}\n\nUser Question: ${userMessage}`
    : userMessage;

  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().length > 0) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: systemPrompt },
              ...history.slice(-8).map((m) => ({
                role: m.role,
                content: m.message,
              })),
              { role: 'user', content: contextPrompt },
            ],
            temperature: 0.5,
          }),
        },
      );
      if (response.ok) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          return { reply: text, engine: 'groq' };
        }
      }
    } catch (err) {
      console.info('Groq chat fallback to Gemini:', summarizeError(err));
    } finally {
      clearTimeout(timer);
    }
  }

  const ai = getGeminiClient();
  if (ai && !isGeminiInCooldown()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const formattedHistory = history
        .slice(-8)
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.message}`)
        .join('\n');

      const response = await Promise.race([
        ai.models.generateContent({
          model: GEMINI_TEXT_MODEL,
          contents: `${formattedHistory ? formattedHistory + '\n' : ''}${contextPrompt}`,
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Gemini chat timeout')), 15000);
        }),
      ]);

      if (response.text) {
        return { reply: response.text, engine: 'gemini' };
      }
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        markGeminiCooldown(60_000);
      }
      console.info('Gemini chat switched to guided reply:', summarizeError(err));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    reply: isGeminiInCooldown()
      ? 'Live AI rate limit was temporarily reached, so TripMate AI switched to guided fallback mode. Your saved itinerary, Google Maps route explorer, scheduled route matches, hotel links, and INR budget breakdown remain fully available—please retry live chat in about a minute.'
      : 'I am currently unable to reach the live AI model, or TripMate AI is running in Demo Mode. You can still inspect your saved itinerary, scheduled route matches, hotel links, and INR budget breakdown, or retry your question in a moment.',
    engine: 'demo',
  };
}
