import axios from 'axios';
import type {
  HealthResponse,
  TravelPlanRecord,
  TripInputRequest,
} from '../types/travel.ts';

const api = axios.create({
  baseURL: '/api',
  timeout: 45000,
});

const LOCAL_CACHE_KEY = 'tripmate_saved_trips_v1';

export function readLocalTrips(): TravelPlanRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TravelPlanRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalTrips(trips: TravelPlanRecord[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(trips));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertLocalTrip(trip: TravelPlanRecord): void {
  const existing = readLocalTrips();
  const next = [trip, ...existing.filter((t) => t.threadId !== trip.threadId)];
  writeLocalTrips(next);
}

export function removeLocalTrip(threadId: string): void {
  const existing = readLocalTrips();
  writeLocalTrips(existing.filter((t) => t.threadId !== threadId));
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/health');
  return data;
}

export async function startTripWorkflow(
  payload: TripInputRequest,
): Promise<{ threadId: string; status: string; record: TravelPlanRecord }> {
  const { data } = await api.post<{
    threadId: string;
    status: string;
    record: TravelPlanRecord;
  }>('/trip/plan', { ...payload, async: true });
  upsertLocalTrip(data.record);
  return data;
}

export async function fetchTripByThreadId(
  threadId: string,
): Promise<TravelPlanRecord> {
  try {
    const { data } = await api.get<TravelPlanRecord>(`/trip/${threadId}`);
    upsertLocalTrip(data);
    return data;
  } catch (err) {
    const local = readLocalTrips().find((t) => t.threadId === threadId);
    if (local) return local;
    throw err;
  }
}

export async function fetchSavedTrips(): Promise<TravelPlanRecord[]> {
  try {
    const { data } = await api.get<{ trips: TravelPlanRecord[] }>('/trips');
    const merged = [...data.trips];
    for (const localTrip of readLocalTrips()) {
      if (!merged.some((t) => t.threadId === localTrip.threadId)) {
        merged.push(localTrip);
      }
    }
    const sorted = merged.sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    writeLocalTrips(sorted);
    return sorted;
  } catch {
    return readLocalTrips();
  }
}

export async function setTripSavedState(
  threadId: string,
  saved: boolean,
): Promise<TravelPlanRecord> {
  const { data } = await api.post<TravelPlanRecord>(`/trip/${threadId}/save`, {
    saved,
  });
  upsertLocalTrip(data);
  return data;
}

export async function deleteSavedTrip(threadId: string): Promise<void> {
  removeLocalTrip(threadId);
  try {
    await api.delete(`/trip/${threadId}`);
  } catch {
    // Already removed locally if server was restarted
  }
}

export async function sendChatMessage(params: {
  threadId?: string | null;
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; message: string }>;
}): Promise<{
  reply: string;
  engine: string;
  threadId: string | null;
  conversations: TravelPlanRecord['conversations'] | null;
}> {
  const { data } = await api.post('/chat', params);
  return data;
}

export interface LocationOption {
  label: string;
  city: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  provider: string;
}

export async function searchOwnLocationsApi(
  query: string,
): Promise<{ provider: string; results: LocationOption[] }> {
  const { data } = await api.get<{ provider: string; results: LocationOption[] }>(
    '/location/own-search',
    { params: { q: query } },
  );
  return data;
}

export async function detectOwnLocationApi(
  lat?: number,
  lon?: number,
): Promise<{
  city: string;
  label: string;
  lat: number;
  lon: number;
  provider: string;
}> {
  const { data } = await api.get('/location/detect-own', {
    params: lat !== undefined && lon !== undefined ? { lat, lon } : {},
  });
  return data;
}

export async function searchDestinationLocationsApi(
  query: string,
): Promise<{ provider: string; results: LocationOption[] }> {
  const { data } = await api.get<{ provider: string; results: LocationOption[] }>(
    '/location/destination-search',
    { params: { q: query } },
  );
  return data;
}

export async function checkScheduledRoutesRagApi(params: {
  query: string;
  origin?: string;
  destination?: string;
  modes?: import('../types/travel.ts').ScheduledRouteMode[];
  topK?: number;
}): Promise<import('../types/travel.ts').ScheduledRoutesRagResult> {
  const { data } = await api.post<
    import('../types/travel.ts').ScheduledRoutesRagResult
  >('/routes/rag-check', params);
  return data;
}
