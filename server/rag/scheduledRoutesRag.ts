import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import fs from 'fs';
import path from 'path';
import type {
  ScheduledRouteMatch,
  ScheduledRouteMode,
  ScheduledRoutesRagResult,
} from '../../src/types/travel.ts';
import {
  GEMINI_TEXT_MODEL,
  isGeminiInCooldown,
  isQuotaOrRateLimitError,
  markGeminiCooldown,
} from '../services/llmService.ts';
import {
  CORPUS_VERSION,
  formatDocForEmbedding,
  SCHEDULED_ROUTES_CORPUS,
  type ScheduledRouteDoc,
} from './scheduledRoutesCorpus.ts';

const CACHE_DIR = path.resolve(process.cwd(), '.tripmate-data');
const EMBEDDING_CACHE_FILE = path.join(CACHE_DIR, 'route-embeddings-cache.json');
const EMBEDDING_MODEL = 'gemini-embedding-2';
const RAG_GENERATION_MODEL = GEMINI_TEXT_MODEL;

interface EmbeddingCachePayload {
  corpusVersion: string;
  embeddingModel: string;
  vectors: Record<string, number[]>;
}

let inMemoryVectors: Record<string, number[]> | null = null;
let indexingPromise: Promise<Record<string, number[]> | null> | null = null;
const queryEmbeddingCache = new Map<string, number[]>();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function readDiskVectorCache(): Record<string, number[]> | null {
  try {
    if (!fs.existsSync(EMBEDDING_CACHE_FILE)) return null;
    const raw = fs.readFileSync(EMBEDDING_CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as EmbeddingCachePayload;
    if (
      parsed.corpusVersion === CORPUS_VERSION &&
      parsed.embeddingModel === EMBEDDING_MODEL &&
      parsed.vectors &&
      Object.keys(parsed.vectors).length === SCHEDULED_ROUTES_CORPUS.length
    ) {
      return parsed.vectors;
    }
  } catch {
    // Ignore corrupted cache and rebuild
  }
  return null;
}

function writeDiskVectorCache(vectors: Record<string, number[]>): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    const payload: EmbeddingCachePayload = {
      corpusVersion: CORPUS_VERSION,
      embeddingModel: EMBEDDING_MODEL,
      vectors,
    };
    fs.writeFileSync(EMBEDDING_CACHE_FILE, JSON.stringify(payload), 'utf-8');
  } catch {
    // Non-fatal if cache write fails
  }
}

async function ensureCorpusVectors(): Promise<Record<string, number[]> | null> {
  if (inMemoryVectors) return inMemoryVectors;

  const fromDisk = readDiskVectorCache();
  if (fromDisk) {
    inMemoryVectors = fromDisk;
    return inMemoryVectors;
  }

  const ai = getGeminiClient();
  if (!ai) return null;

  if (indexingPromise) return indexingPromise;

  indexingPromise = (async () => {
    try {
      const vectors: Record<string, number[]> = {};
      const batchSize = 15;

      for (let i = 0; i < SCHEDULED_ROUTES_CORPUS.length; i += batchSize) {
        const slice = SCHEDULED_ROUTES_CORPUS.slice(i, i + batchSize);
        const contents = slice.map((doc) => ({
          parts: [{ text: formatDocForEmbedding(doc) }],
        }));
        const res = await Promise.race([
          ai.models.embedContent({
            model: EMBEDDING_MODEL,
            contents,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Corpus embedding timeout')), 12000),
          ),
        ]);

        const embeddings = res.embeddings ?? [];
        slice.forEach((doc, idx) => {
          const vals = embeddings[idx]?.values;
          if (Array.isArray(vals) && vals.length > 0) {
            vectors[doc.docId] = vals;
          }
        });
      }

      if (Object.keys(vectors).length === SCHEDULED_ROUTES_CORPUS.length) {
        inMemoryVectors = vectors;
        writeDiskVectorCache(vectors);
        return vectors;
      }
      return null;
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        markGeminiCooldown(60_000);
      }
      console.info('Scheduled routes RAG switched to lexical BM25 fallback.');
      return null;
    } finally {
      indexingPromise = null;
    }
  })();

  return indexingPromise;
}

async function embedQueryText(queryText: string): Promise<number[] | null> {
  const key = queryText.trim().toLowerCase();
  const cached = queryEmbeddingCache.get(key);
  if (cached) return cached;

  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const res = await Promise.race([
      ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: { parts: [{ text: queryText }] },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Query embedding timeout')), 5000),
      ),
    ]);

    const vals = res.embeddings?.[0]?.values;
    if (Array.isArray(vals) && vals.length > 0) {
      if (queryEmbeddingCache.size >= 100) {
        const firstKey = queryEmbeddingCache.keys().next().value;
        if (firstKey) queryEmbeddingCache.delete(firstKey);
      }
      queryEmbeddingCache.set(key, vals);
      return vals;
    }
    return null;
  } catch {
    return null;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function computeLexicalAndCorridorScore(
  doc: ScheduledRouteDoc,
  query: string,
  origin?: string,
  destination?: string,
): { score: number; reason: string } {
  const qLower = query.toLowerCase();
  const originLower = (origin || '').trim().toLowerCase();
  const destLower = (destination || '').trim().toLowerCase();

  const docOrigin = doc.originCity.toLowerCase();
  const docDest = doc.destinationCity.toLowerCase();
  const docText = formatDocForEmbedding(doc).toLowerCase();

  let points = 0;
  const reasons: string[] = [];

  const exactOriginMatch =
    (originLower && (docOrigin.includes(originLower) || originLower.includes(docOrigin))) ||
    qLower.includes(docOrigin) ||
    doc.originCode
      .toLowerCase()
      .split('/')
      .some((c) => qLower.includes(c.trim()));

  const exactDestMatch =
    (destLower && (docDest.includes(destLower) || destLower.includes(docDest))) ||
    qLower.includes(docDest) ||
    doc.destinationCode
      .toLowerCase()
      .split('/')
      .some((c) => qLower.includes(c.trim()));

  if (exactOriginMatch && exactDestMatch) {
    points += 0.58;
    reasons.push(`Direct ${doc.originCity} → ${doc.destinationCity} corridor`);
  } else if (
    (originLower && docDest.includes(originLower) && destLower && docOrigin.includes(destLower))
  ) {
    points += 0.42;
    reasons.push(`Return corridor ${doc.originCity} ↔ ${doc.destinationCity}`);
  } else if (exactDestMatch) {
    points += 0.28;
    reasons.push(`Serves destination ${doc.destinationCity}`);
  } else if (exactOriginMatch) {
    points += 0.22;
    reasons.push(`Departs from ${doc.originCity}`);
  }

  // Mode intent match
  const modeKeyword = doc.mode.toLowerCase().split(' ')[0];
  if (qLower.includes(modeKeyword) || (modeKeyword === 'train' && qLower.includes('rail'))) {
    points += 0.14;
    reasons.push(`Matches ${doc.mode} mode`);
  }

  // Token overlap (BM25-inspired TF overlap)
  const queryTokens = Array.from(new Set(tokenize(query)));
  if (queryTokens.length > 0) {
    let matchedTokens = 0;
    for (const tok of queryTokens) {
      if (docText.includes(tok) || doc.tags.includes(tok)) {
        matchedTokens += 1;
      }
    }
    const overlapRatio = matchedTokens / queryTokens.length;
    points += overlapRatio * 0.28;
  }

  return {
    score: Math.min(1, points),
    reason: reasons.length > 0 ? reasons.join(' · ') : `Semantic match (${doc.mode})`,
  };
}

export interface RetrieveScheduledRoutesParams {
  query: string;
  origin?: string;
  destination?: string;
  modes?: ScheduledRouteMode[];
  topK?: number;
}

export async function retrieveScheduledRoutes(
  params: RetrieveScheduledRoutesParams,
): Promise<{
  matches: ScheduledRouteMatch[];
  retrievalMethod: 'gemini-embedding-2+hybrid' | 'lexical-bm25-fallback';
  indexedCorpusSize: number;
}> {
  const topK = params.topK ?? 6;
  const candidates =
    params.modes && params.modes.length > 0
      ? SCHEDULED_ROUTES_CORPUS.filter((d) => params.modes!.includes(d.mode))
      : SCHEDULED_ROUTES_CORPUS;

  const enrichedQuery = [
    params.query,
    params.origin ? `Origin: ${params.origin}` : '',
    params.destination ? `Destination: ${params.destination}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const [corpusVectors, queryVector] = await Promise.all([
    ensureCorpusVectors(),
    embedQueryText(enrichedQuery),
  ]);

  const usingEmbeddings = Boolean(corpusVectors && queryVector);

  const scored: ScheduledRouteMatch[] = candidates.map((doc) => {
    const lex = computeLexicalAndCorridorScore(
      doc,
      params.query,
      params.origin,
      params.destination,
    );

    let similarityScore = lex.score;
    let matchedReason = lex.reason;

    if (usingEmbeddings && corpusVectors && queryVector && corpusVectors[doc.docId]) {
      const vecSim = cosineSimilarity(queryVector, corpusVectors[doc.docId]);
      // Scale typical embedding cosine band (~0.35..0.85) cleanly alongside corridor lexical signals
      const normVec = Math.max(0, Math.min(1, (vecSim - 0.25) / 0.6));
      similarityScore = Math.min(
        0.99,
        Number((normVec * 0.55 + lex.score * 0.45).toFixed(3)),
      );
      if (lex.score < 0.2 && normVec > 0.45) {
        matchedReason = `Vector semantic match (${doc.originCity} → ${doc.destinationCity})`;
      }
    } else {
      similarityScore = Number(Math.min(0.99, lex.score).toFixed(3));
    }

    return {
      docId: doc.docId,
      mode: doc.mode,
      originCity: doc.originCity,
      originCode: doc.originCode,
      destinationCity: doc.destinationCity,
      destinationCode: doc.destinationCode,
      operator: doc.operator,
      serviceNumber: doc.serviceNumber,
      departureHub: doc.departureHub,
      arrivalHub: doc.arrivalHub,
      departureTime: doc.departureTime,
      arrivalTime: doc.arrivalTime,
      durationLabel: doc.durationLabel,
      operatingDays: doc.operatingDays,
      typicalFareInr: doc.typicalFareInr,
      bookingPortal: doc.bookingPortal,
      notes: doc.notes,
      similarityScore,
      matchedReason,
    };
  });

  scored.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    matches: scored.slice(0, topK),
    retrievalMethod: usingEmbeddings
      ? 'gemini-embedding-2+hybrid'
      : 'lexical-bm25-fallback',
    indexedCorpusSize: SCHEDULED_ROUTES_CORPUS.length,
  };
}

export async function checkScheduledRoutesWithRag(params: {
  query: string;
  origin?: string;
  destination?: string;
  modes?: ScheduledRouteMode[];
  topK?: number;
}): Promise<ScheduledRoutesRagResult> {
  const { matches, retrievalMethod, indexedCorpusSize } =
    await retrieveScheduledRoutes({
      query: params.query,
      origin: params.origin,
      destination: params.destination,
      modes: params.modes,
      topK: params.topK ?? 6,
    });

  let answerSummary = '';
  const ai = getGeminiClient();

  if (ai && matches.length > 0 && !isGeminiInCooldown()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const contextBlocks = matches
        .map(
          (m) =>
            `[${m.docId}] (${m.mode}, score=${m.similarityScore}): ${m.originCity} (${m.originCode}) → ${m.destinationCity} (${m.destinationCode}) | ${m.operator} ${m.serviceNumber} | Dep ${m.departureTime} from ${m.departureHub} → Arr ${m.arrivalTime} at ${m.arrivalHub} | Duration: ${m.durationLabel} | Days: ${m.operatingDays} | Typical Fare: ₹${m.typicalFareInr} | Notes: ${m.notes}`,
        )
        .join('\n');

      const prompt = `User Schedule Check Query: "${params.query}"
${params.origin ? `Requested Origin: ${params.origin}` : ''}
${params.destination ? `Requested Destination: ${params.destination}` : ''}

Retrieved Scheduled Route Documents:
${contextBlocks}

Write a concise, grounded 2-4 sentence summary answering the user's scheduled route check strictly from the retrieved documents above.
Rules:
1. Cite exact document IDs in brackets like [RAIL-17419-BZA-VSG] or [AIR-6E-HYD-GOI].
2. State real timings, operating days, and indicative INR fares from the retrieved documents.
3. If no exact origin->destination direct match appears in the retrieved docs, explain the closest connecting hub route found in the index (for example travelling via Hyderabad/Bengaluru) without inventing any schedules.
4. Remind the traveller briefly that seat availability must be confirmed on the operator portal.`;

      const res = await Promise.race([
        ai.models.generateContent({
          model: RAG_GENERATION_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a factual scheduled-transit RAG verifier. Never invent train numbers, flight numbers, or timings outside the provided context.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('RAG synthesis timeout')), 7000);
        }),
      ]);

      answerSummary = (res.text || '').trim();
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        markGeminiCooldown(60_000);
      }
      console.info('RAG summary switched to deterministic index summary.');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (!answerSummary) {
    if (matches.length === 0) {
      answerSummary =
        'No matching scheduled route documents were found in the indexed corpus. Check official portals (IRCTC, RedBus, or airlines) for live schedules.';
    } else {
      const topList = matches
        .slice(0, 3)
        .map(
          (m) =>
            `[${m.docId}] ${m.mode}: ${m.operator} (${m.departureTime} → ${m.arrivalTime}, ${m.operatingDays}, ~₹${m.typicalFareInr})`,
        )
        .join('; ');
      answerSummary = `Top retrieved scheduled routes from the index: ${topList}. Confirm live seat availability directly on the listed operator booking portals.`;
    }
  }

  return {
    query: params.query,
    retrievalMethod,
    embeddingModel:
      retrievalMethod === 'gemini-embedding-2+hybrid'
        ? EMBEDDING_MODEL
        : 'BM25 Corridor Index',
    indexedCorpusSize,
    answerSummary,
    matches,
    checkedAt: new Date().toISOString(),
  };
}
