export const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

export const HAS_GOOGLE_MAPS_KEY = Boolean(
  GOOGLE_MAPS_API_KEY && GOOGLE_MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY',
);

export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

/**
 * Tier 2 Google Maps Platform quota check.
 * Dispatches 'gmp-quota-exceeded' ONLY on explicit quota/rate-limit signals
 * (429, RESOURCE_EXHAUSTED, OVER_QUERY_LIMIT, QuotaExceededError, OverQuotaMapError),
 * avoiding false positives on empty search results or missing routes.
 */
export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { status?: unknown; code?: unknown; message?: unknown };
  };
  const candidates = [
    anyErr.status,
    anyErr.code,
    anyErr.message,
    anyErr.error?.status,
    anyErr.error?.code,
    anyErr.error?.message,
    String(err),
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v));

  const joined = candidates.join(' ');
  return (
    joined.includes('429') ||
    joined.includes('RESOURCE_EXHAUSTED') ||
    joined.includes('OVER_QUERY_LIMIT') ||
    joined.includes('OverQuotaMapError') ||
    joined.includes('QuotaExceededError')
  );
}

export function checkAndDispatchQuotaError(err: unknown): boolean {
  if (isQuotaError(err)) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    return true;
  }
  return false;
}
