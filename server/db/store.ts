import fs from 'fs';
import path from 'path';
import type { ConversationMessage, TravelPlanRecord } from '../../src/types/travel.ts';

const DATA_DIR = path.resolve(process.cwd(), '.tripmate-data');
const STORE_FILE = path.join(DATA_DIR, 'trips.json');

interface StoreSchema {
  trips: Record<string, TravelPlanRecord>;
}

const memoryStore: StoreSchema = {
  trips: {},
};

let initialized = false;

function ensureLoaded() {
  if (initialized) return;
  initialized = true;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoreSchema;
      if (parsed && parsed.trips) {
        memoryStore.trips = parsed.trips;
      }
    }
  } catch (err) {
    console.warn('Could not load persisted trips file, starting fresh:', err);
  }
}

function flushToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(memoryStore, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn('Could not write trips file:', err);
  }
}

export function saveCheckpoint(record: TravelPlanRecord): TravelPlanRecord {
  ensureLoaded();
  record.updatedAt = new Date().toISOString();
  memoryStore.trips[record.threadId] = record;
  flushToDisk();
  return record;
}

export function getTripByThreadId(threadId: string): TravelPlanRecord | null {
  ensureLoaded();
  return memoryStore.trips[threadId] ?? null;
}

export function listSavedTrips(): TravelPlanRecord[] {
  ensureLoaded();
  return Object.values(memoryStore.trips)
    .filter((t) => t.saved || t.status === 'completed')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function markTripSaved(threadId: string, saved: boolean): TravelPlanRecord | null {
  ensureLoaded();
  const existing = memoryStore.trips[threadId];
  if (!existing) return null;
  existing.saved = saved;
  existing.updatedAt = new Date().toISOString();
  flushToDisk();
  return existing;
}

export function deleteTripByThreadId(threadId: string): boolean {
  ensureLoaded();
  if (!memoryStore.trips[threadId]) return false;
  delete memoryStore.trips[threadId];
  flushToDisk();
  return true;
}

export function appendConversationMessage(
  threadId: string,
  role: 'user' | 'assistant',
  message: string,
): ConversationMessage | null {
  ensureLoaded();
  const existing = memoryStore.trips[threadId];
  if (!existing) return null;
  if (!Array.isArray(existing.conversations)) {
    existing.conversations = [];
  }
  const entry: ConversationMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    role,
    message,
    timestamp: new Date().toISOString(),
  };
  existing.conversations.push(entry);
  existing.updatedAt = entry.timestamp;
  flushToDisk();
  return entry;
}
