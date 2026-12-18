import type { LocationPoint } from '../../src/types/travel.ts';

export interface LocationSuggestion {
  label: string;
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  provider: string;
}

// ============================================================================
// 1. OWN LOCATION API (Origin): Open-Meteo Geocoding + BigDataCloud + ipwho.is
// ============================================================================

export async function searchOwnLocations(
  query: string,
): Promise<LocationSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      q,
    )}&count=6&language=en&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return [];
    const payload = (await res.json()) as {
      results?: Array<{
        name?: string;
        admin1?: string;
        country?: string;
        latitude?: number;
        longitude?: number;
      }>;
    };

    return (payload.results ?? [])
      .filter((r) => r.name && r.latitude !== undefined && r.longitude !== undefined)
      .map((r) => {
        const parts = [r.name, r.admin1, r.country].filter(Boolean);
        return {
          label: parts.join(', '),
          city: r.name || q,
          region: r.admin1 || '',
          country: r.country || '',
          lat: Number(r.latitude),
          lon: Number(r.longitude),
          provider: 'Open-Meteo Geocoding API',
        };
      });
  } catch {
    return [];
  }
}

export async function resolveOwnLocationCoords(
  placeName: string,
): Promise<LocationPoint | null> {
  const results = await searchOwnLocations(placeName);
  if (results.length > 0) {
    const top = results[0];
    return {
      lat: top.lat,
      lon: top.lon,
      displayName: top.label,
      provider: 'Open-Meteo Geocoding API',
    };
  }
  return null;
}

export async function reverseGeocodeWithGoogleMaps(
  lat: number,
  lon: number,
): Promise<{
  city: string;
  label: string;
  lat: number;
  lon: number;
  provider: string;
} | null> {
  const apiKey =
    [process.env.VITE_GOOGLE_MAPS_API_KEY, process.env.GOOGLE_MAPS_API_KEY]
      .map((k) => (k || '').trim())
      .find((k) => Boolean(k && k !== 'MY_GOOGLE_MAPS_API_KEY')) || '';
  if (!apiKey) return null;

  // 1. Modern Google Maps Geocoding API v4 (per CF1 server-side proxy & geocoding-api-web-api)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.append('location.latitude', String(lat));
      url.searchParams.append('location.longitude', String(lon));
      url.searchParams.append('languageCode', 'en');

      const res = await fetch(url.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.formattedAddress,results.addressComponents,results.types',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            formattedAddress?: string;
            addressComponents?: Array<{
              longText?: string;
              shortText?: string;
              types?: string[];
            }>;
          }>;
        };

        const components = (data.results ?? []).flatMap(
          (r) => r.addressComponents ?? [],
        );
        const findComp = (targetType: string) =>
          components.find((c) => c.types?.includes(targetType))?.longText;

        const city =
          findComp('locality') ||
          findComp('administrative_area_level_2') ||
          findComp('sublocality_level_1') ||
          findComp('administrative_area_level_1');
        const state = findComp('administrative_area_level_1');
        const country = findComp('country');

        if (city) {
          const label = [city, state, country]
            .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
            .join(', ');
          return {
            city,
            label: label || data.results?.[0]?.formattedAddress || city,
            lat,
            lon,
            provider: 'Google Maps Geocoding API',
          };
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to Places API (New)
  }

  // 2. Modern Google Maps Places API (New) Nearby Search fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        'https://places.googleapis.com/v1/places:searchNearby',
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'places.displayName,places.formattedAddress,places.addressComponents',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
          body: JSON.stringify({
            maxResultCount: 3,
            languageCode: 'en',
            locationRestriction: {
              circle: {
                center: { latitude: lat, longitude: lon },
                radius: 15000,
              },
            },
          }),
        },
      );

      if (res.ok) {
        const data = (await res.json()) as {
          places?: Array<{
            displayName?: { text?: string };
            formattedAddress?: string;
            addressComponents?: Array<{
              longText?: string;
              types?: string[];
            }>;
          }>;
        };
        const first = data.places?.[0];
        if (first) {
          const comps = first.addressComponents ?? [];
          const findComp = (t: string) =>
            comps.find((c) => c.types?.includes(t))?.longText;
          const city =
            findComp('locality') ||
            findComp('administrative_area_level_2') ||
            findComp('sublocality_level_1') ||
            findComp('administrative_area_level_1') ||
            first.displayName?.text;
          const state = findComp('administrative_area_level_1');
          const country = findComp('country');
          if (city) {
            const label = [city, state, country]
              .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
              .join(', ');
            return {
              city,
              label: label || first.formattedAddress || city,
              lat,
              lon,
              provider: 'Google Maps Places API (New)',
            };
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to Nominatim / Photon
  }

  return null;
}

export async function detectOwnLocation(
  lat?: number,
  lon?: number,
  clientIp?: string,
): Promise<{
  city: string;
  label: string;
  lat: number;
  lon: number;
  provider: string;
} | null> {
  // If GPS / Map coordinates are provided, prioritize Google Maps reverse geocoding
  if (
    lat !== undefined &&
    lon !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lon)
  ) {
    const googleResolved = await reverseGeocodeWithGoogleMaps(lat, lon);
    if (googleResolved) {
      return googleResolved;
    }

    // Fallback 1: OpenStreetMap Nominatim Reverse Geocode API
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
          lat,
        )}&lon=${encodeURIComponent(lon)}&zoom=10&addressdetails=1`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'TripMateAI/1.0 (own-location-reverse-geocode)',
            Accept: 'application/json',
          },
        });

        if (res.ok) {
          const data = (await res.json()) as {
            address?: {
              city?: string;
              town?: string;
              village?: string;
              suburb?: string;
              county?: string;
              state_district?: string;
              state?: string;
              country?: string;
            };
          };
          const addr = data.address || {};
          const city =
            addr.city ||
            addr.town ||
            addr.village ||
            addr.suburb ||
            addr.state_district ||
            addr.county ||
            addr.state;
          if (city) {
            const label = [city, addr.state, addr.country]
              .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
              .join(', ');
            return {
              city,
              label,
              lat,
              lon,
              provider: 'OpenStreetMap Nominatim Reverse API',
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall through to Photon reverse geocode
    }

    // Fallback 2: Photon reverse lookup
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(
          lat,
        )}&lon=${encodeURIComponent(lon)}&lang=en`;
        const res = await fetch(url, { signal: controller.signal });
        if (res.ok) {
          const data = (await res.json()) as {
            features?: Array<{
              properties?: {
                city?: string;
                name?: string;
                state?: string;
                country?: string;
              };
            }>;
          };
          const props = data.features?.[0]?.properties;
          const city = props?.city || props?.name || props?.state;
          if (city) {
            return {
              city,
              label: [city, props?.state, props?.country]
                .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
                .join(', '),
              lat,
              lon,
              provider: 'Photon Reverse Geocode API',
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall through to IP geolocation
    }
  }

  const sanitizedIp = clientIp?.replace(/^::ffff:/i, '').trim();
  const isPublicIp =
    Boolean(sanitizedIp) &&
    !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc00:|fe80:)/i.test(
      sanitizedIp!,
    );

  // Never look up the server/container datacenter IP when no public client IP is present
  if (!isPublicIp) {
    return null;
  }

  // Fallback 1: ipwho.is IP Geolocation API using the forwarded public client IP
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://ipwho.is/${encodeURIComponent(sanitizedIp!)}`;
      const res = await fetch(url, { signal: controller.signal });

      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        };
        if (data.success && data.city && data.latitude && data.longitude) {
          const googleRefined = await reverseGeocodeWithGoogleMaps(
            data.latitude,
            data.longitude,
          );
          if (googleRefined) {
            return googleRefined;
          }
          return {
            city: data.city,
            label: [data.city, data.region, data.country].filter(Boolean).join(', '),
            lat: data.latitude,
            lon: data.longitude,
            provider: 'ipwho.is IP Geolocation API',
          };
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to GeoJS
  }

  // Fallback 2: GeoJS IP Geolocation API using the forwarded public client IP
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(sanitizedIp!)}.json`;
      const res = await fetch(url, { signal: controller.signal });

      if (res.ok) {
        const data = (await res.json()) as {
          city?: string;
          region?: string;
          country?: string;
          latitude?: string;
          longitude?: string;
        };
        const parsedLat = Number(data.latitude);
        const parsedLon = Number(data.longitude);
        if (data.city && Number.isFinite(parsedLat) && Number.isFinite(parsedLon)) {
          const googleRefined = await reverseGeocodeWithGoogleMaps(
            parsedLat,
            parsedLon,
          );
          if (googleRefined) {
            return googleRefined;
          }
          return {
            city: data.city,
            label: [data.city, data.region, data.country].filter(Boolean).join(', '),
            lat: parsedLat,
            lon: parsedLon,
            provider: 'GeoJS IP Geolocation API',
          };
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // ignore
  }

  return null;
}

// ============================================================================
// 2. DESTINATION LOCATION API: Photon (Komoot) API + Nominatim OSM fallback
// ============================================================================

export async function searchDestinationLocations(
  query: string,
): Promise<LocationSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // Primary: Photon (Komoot) Place & Tourism Geocoding API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      q,
    )}&limit=6&lang=en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            city?: string;
            state?: string;
            country?: string;
            osm_value?: string;
          };
        }>;
      };

      const suggestions = (data.features ?? [])
        .filter((f) => f.geometry?.coordinates && f.properties?.name)
        .map((f) => {
          const [lon, lat] = f.geometry!.coordinates!;
          const p = f.properties!;
          const city = p.name || p.city || q;
          const label = [city, p.state, p.country]
            .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
            .join(', ');
          return {
            label,
            city,
            region: p.state || '',
            country: p.country || '',
            lat,
            lon,
            provider: 'Photon (Komoot) Location API',
          };
        });

      if (suggestions.length > 0) return suggestions;
    }
  } catch {
    // Fall back to Nominatim
  }

  // Fallback: OpenStreetMap Nominatim
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(
      q,
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'TripMateAI/1.0 (destination-search)',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      name?: string;
      address?: { state?: string; country?: string };
    }>;

    return data
      .filter((item) => item.lat && item.lon)
      .map((item) => ({
        label: item.display_name || q,
        city: item.name || item.display_name?.split(',')[0] || q,
        region: item.address?.state || '',
        country: item.address?.country || '',
        lat: Number(item.lat),
        lon: Number(item.lon),
        provider: 'OpenStreetMap Nominatim API',
      }));
  } catch {
    return [];
  }
}

export async function resolveDestinationCoords(
  placeName: string,
): Promise<LocationPoint | null> {
  const results = await searchDestinationLocations(placeName);
  if (results.length > 0) {
    const top = results[0];
    return {
      lat: top.lat,
      lon: top.lon,
      displayName: top.label,
      provider: top.provider,
    };
  }
  return null;
}
