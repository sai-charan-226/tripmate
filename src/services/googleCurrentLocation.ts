// Source: Google Maps Platform Code Assist
import {
  checkAndDispatchQuotaError,
  GMP_ATTRIBUTION_ID,
  GOOGLE_MAPS_API_KEY,
  HAS_GOOGLE_MAPS_KEY,
} from '../lib/googleMaps.ts';
import { detectOwnLocationApi } from './api.ts';

export interface ResolvedCurrentLocation {
  city: string;
  label: string;
  coords: { lat: number; lng: number };
  provider: string;
  sourceMethod:
    | 'browser_gps_google_maps'
    | 'google_geolocation_api'
    | 'browser_ip_google_maps'
    | 'map_pin';
}

function extractCityFromAddressComponents(
  comps: google.maps.places.AddressComponent[] | undefined | null,
): { city: string | null; labelParts: string[] } {
  if (!comps || comps.length === 0) return { city: null, labelParts: [] };
  const findComp = (type: string) =>
    comps.find((c) => c.types?.includes(type))?.longText || null;

  const city =
    findComp('locality') ||
    findComp('administrative_area_level_2') ||
    findComp('sublocality_level_1') ||
    findComp('administrative_area_level_1');
  const state = findComp('administrative_area_level_1');
  const country = findComp('country');

  const labelParts = [city, state, country].filter(
    (v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i,
  );
  return { city, labelParts };
}

/**
 * Resolves coordinates to a human-readable city/area using Google Maps Places API (New)
 * inside the browser JS SDK (no CORS restrictions).
 */
export async function reverseGeocodeWithGooglePlacesSdk(
  lat: number,
  lng: number,
  placesLib: google.maps.PlacesLibrary | null,
): Promise<{ city: string; label: string; provider: string } | null> {
  if (!placesLib || !HAS_GOOGLE_MAPS_KEY) return null;

  try {
    const { places } = await placesLib.Place.searchNearby({
      fields: ['displayName', 'formattedAddress', 'addressComponents'],
      locationRestriction: {
        center: { lat, lng },
        radius: 15000,
      },
      maxResultCount: 3,
      rankPreference: 'DISTANCE',
      internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
    });

    const top = places?.[0];
    if (!top) return null;

    const { city, labelParts } = extractCityFromAddressComponents(
      top.addressComponents,
    );
    const resolvedCity =
      city ||
      top.displayName ||
      top.formattedAddress?.split(',')[0]?.trim() ||
      null;

    if (!resolvedCity) return null;

    return {
      city: resolvedCity,
      label:
        labelParts.length > 0
          ? labelParts.join(', ')
          : top.formattedAddress || resolvedCity,
      provider: 'Google Maps Places API (New)',
    };
  } catch (err: unknown) {
    checkAndDispatchQuotaError(err);
    return null;
  }
}

/**
 * Reverse geocodes any (lat, lng) pair prioritizing Google Maps:
 * 1) Server proxy (Google Maps Geocoding API v4 -> Google Places API (New))
 * 2) Client Google Maps Places JS SDK fallback
 * 3) Server Nominatim / Photon fallback
 */
export async function resolveCoordsToCityWithGoogleMaps(
  lat: number,
  lng: number,
  placesLib: google.maps.PlacesLibrary | null,
): Promise<{ city: string; label: string; provider: string } | null> {
  try {
    const serverRes = await detectOwnLocationApi(lat, lng);
    if (serverRes.provider.startsWith('Google Maps')) {
      return {
        city: serverRes.city,
        label: serverRes.label,
        provider: serverRes.provider,
      };
    }

    // If backend fell back to Nominatim/Photon, check client Places SDK for Google resolution
    const sdkRes = await reverseGeocodeWithGooglePlacesSdk(lat, lng, placesLib);
    if (sdkRes) {
      return sdkRes;
    }

    return {
      city: serverRes.city,
      label: serverRes.label,
      provider: serverRes.provider,
    };
  } catch {
    const sdkRes = await reverseGeocodeWithGooglePlacesSdk(lat, lng, placesLib);
    if (sdkRes) return sdkRes;
    return null;
  }
}

/**
 * Google Maps Geolocation API (v1/geolocate) called from browser so the
 * device's real network IP (not the cloud server IP) is used when GPS is blocked.
 */
async function geolocateViaGoogleMapsApi(): Promise<{
  lat: number;
  lng: number;
} | null> {
  if (!HAS_GOOGLE_MAPS_KEY) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://www.googleapis.com/geolocation/v1/geolocate?key=${encodeURIComponent(
        GOOGLE_MAPS_API_KEY,
      )}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
        },
        body: JSON.stringify({ considerIp: true }),
      },
    );

    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return null;
    }

    if (!res.ok) return null;

    const data = (await res.json()) as {
      location?: { lat?: number; lng?: number };
    };
    if (
      data.location &&
      Number.isFinite(data.location.lat) &&
      Number.isFinite(data.location.lng)
    ) {
      return {
        lat: Number(data.location.lat),
        lng: Number(data.location.lng),
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function detectBrowserIpCoordinates(): Promise<{
  lat: number;
  lng: number;
  city?: string;
  label?: string;
} | null> {
  // Primary browser-side IP geolocation (GeoJS)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as {
          city?: string;
          region?: string;
          country?: string;
          latitude?: string;
          longitude?: string;
        };
        const lat = Number(data.latitude);
        const lng = Number(data.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return {
            lat,
            lng,
            city: data.city,
            label: [data.city, data.region, data.country]
              .filter(Boolean)
              .join(', '),
          };
        }
      }
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // Fall through to ipwho.is
  }

  // Secondary browser-side IP geolocation (ipwho.is)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch('https://ipwho.is/', {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        };
        if (
          data.success &&
          Number.isFinite(data.latitude) &&
          Number.isFinite(data.longitude)
        ) {
          return {
            lat: Number(data.latitude),
            lng: Number(data.longitude),
            city: data.city,
            label: [data.city, data.region, data.country]
              .filter(Boolean)
              .join(', '),
          };
        }
      }
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // ignore
  }

  return null;
}

async function getBrowserGpsCoordinates(): Promise<{
  lat: number;
  lng: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return null;
  }

  // Skip waiting on timeout if browser/iframe explicitly denied geolocation permission
  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({
        name: 'geolocation',
      });
      if (perm.state === 'denied') {
        return null;
      }
    }
  } catch {
    // Permissions API not supported for geolocation in some browsers; continue
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => resolve(null),
      {
        enableHighAccuracy: false,
        timeout: 5500,
        maximumAge: 60000,
      },
    );
  });
}

/**
 * Unified "Use My Location" pipeline backed by Google Maps:
 * 1. Browser GPS -> Google Maps Geocoding / Places reverse geocode
 * 2. Google Maps Geolocation API (browser IP) -> Google Maps reverse geocode
 * 3. Browser IP fallback -> Google Maps reverse geocode
 * 4. Server X-Forwarded-For IP fallback (never server datacenter IP)
 */
export async function detectCurrentLocationWithGoogleMaps(
  placesLib: google.maps.PlacesLibrary | null,
): Promise<ResolvedCurrentLocation> {
  // Tier 1: Browser GPS + Google Maps reverse geocoding
  const gpsCoords = await getBrowserGpsCoordinates();
  if (gpsCoords) {
    const resolved = await resolveCoordsToCityWithGoogleMaps(
      gpsCoords.lat,
      gpsCoords.lng,
      placesLib,
    );
    if (resolved) {
      return {
        city: resolved.city,
        label: resolved.label,
        coords: gpsCoords,
        provider: resolved.provider,
        sourceMethod: 'browser_gps_google_maps',
      };
    }
  }

  // Tier 2: Google Maps Geolocation API (direct from browser IP)
  const gmpGeoCoords = await geolocateViaGoogleMapsApi();
  if (gmpGeoCoords) {
    const resolved = await resolveCoordsToCityWithGoogleMaps(
      gmpGeoCoords.lat,
      gmpGeoCoords.lng,
      placesLib,
    );
    if (resolved) {
      return {
        city: resolved.city,
        label: resolved.label,
        coords: gmpGeoCoords,
        provider: `Google Maps Geolocation + ${resolved.provider.replace(/^Google Maps\s+/i, '')}`,
        sourceMethod: 'google_geolocation_api',
      };
    }
  }

  // Tier 3: Browser-side IP geolocation + Google Maps reverse geocoding
  const browserIp = await detectBrowserIpCoordinates();
  if (browserIp) {
    const resolved = await resolveCoordsToCityWithGoogleMaps(
      browserIp.lat,
      browserIp.lng,
      placesLib,
    );
    if (resolved) {
      return {
        city: resolved.city,
        label: resolved.label,
        coords: { lat: browserIp.lat, lng: browserIp.lng },
        provider: resolved.provider,
        sourceMethod: 'browser_ip_google_maps',
      };
    }
    if (browserIp.city) {
      return {
        city: browserIp.city,
        label: browserIp.label || browserIp.city,
        coords: { lat: browserIp.lat, lng: browserIp.lng },
        provider: 'Browser IP + Google Maps Pin',
        sourceMethod: 'browser_ip_google_maps',
      };
    }
  }

  // Tier 4: Server forwarded-IP detection (only succeeds with public client IP)
  try {
    const serverRes = await detectOwnLocationApi();
    return {
      city: serverRes.city,
      label: serverRes.label,
      coords: { lat: serverRes.lat, lng: serverRes.lon },
      provider: serverRes.provider,
      sourceMethod: 'browser_ip_google_maps',
    };
  } catch {
    throw new Error(
      'Location permission is blocked in this browser. Click "Pick on Google Map" below or type your starting city.',
    );
  }
}
