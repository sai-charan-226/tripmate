import React, { useEffect, useState } from 'react';
import {
  Database,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { checkScheduledRoutesRagApi } from '../services/api.ts';
import type {
  ScheduledRouteMode,
  ScheduledRoutesRagResult,
} from '../types/travel.ts';

interface ScheduledRoutesRagPanelProps {
  origin: string;
  destination: string;
  initialResult?: ScheduledRoutesRagResult;
  compact?: boolean;
}

const MODE_FILTERS: Array<'All' | ScheduledRouteMode> = [
  'All',
  'Flight',
  'Train',
  'Bus',
  'Ferry / Boat',
  'Metro / Shuttle',
];

export function ScheduledRoutesRagPanel({
  origin,
  destination,
  initialResult,
  compact = false,
}: ScheduledRoutesRagPanelProps) {
  const [result, setResult] = useState<ScheduledRoutesRagResult | undefined>(
    initialResult,
  );
  const [query, setQuery] = useState(
    initialResult?.query ||
      `Check scheduled flights, trains, and buses from ${origin} to ${destination}`,
  );
  const [selectedMode, setSelectedMode] = useState<'All' | ScheduledRouteMode>('All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialResult) {
      setResult(initialResult);
    }
  }, [initialResult]);

  const runRagCheck = async (
    customQuery?: string,
    modeOverride?: 'All' | ScheduledRouteMode,
  ) => {
    const activeMode = modeOverride ?? selectedMode;
    const effectiveQuery =
      (customQuery ?? query).trim() ||
      `Check scheduled ${activeMode === 'All' ? 'flights, trains, and buses' : activeMode.toLowerCase()} from ${origin} to ${destination}`;

    setLoading(true);
    setError(null);
    try {
      const data = await checkScheduledRoutesRagApi({
        query: effectiveQuery,
        origin: origin.trim() || undefined,
        destination: destination.trim() || undefined,
        modes: activeMode === 'All' ? undefined : [activeMode],
        topK: compact ? 4 : 6,
      });
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to check scheduled routes via RAG right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runRagCheck();
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              Scheduled Routes RAG Checker
            </h2>
          </div>
        </div>
        {result && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-mono font-semibold text-blue-700">
              {result.embeddingModel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{result.indexedCorpusSize} indexed corridors</span>
          </div>
        )}
      </div>

      <p className="mt-1.5 text-xs text-slate-500">
        Retrieves scheduled train numbers, airline corridors, overnight buses, and ferry timetables using vector similarity search + grounded AI verification.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Ask e.g. "Overnight trains or morning flights from ${origin || 'Origin'} to ${destination || 'Destination'}"`}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
          )}
          <span>{loading ? 'Retrieving...' : 'Check Scheduled Routes'}</span>
        </button>
      </form>

      {/* Mode filter tabs */}
      <div className="mt-3 flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 w-fit">
        {MODE_FILTERS.map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => {
              setSelectedMode(mode);
              if (result) {
                void runRagCheck(query, mode);
              }
            }}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedMode === mode
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-4 space-y-4">
          {/* Grounded AI RAG Synthesis */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-relaxed text-slate-800">
            <span className="font-semibold text-blue-800">RAG Schedule Answer: </span>
            {result.answerSummary}
          </div>

          {/* Retrieved Corpus Matches */}
          <div className="grid gap-3 md:grid-cols-2">
            {result.matches.map((m) => (
              <div
                key={m.docId}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-mono font-semibold text-violet-700">
                        {m.docId}
                      </span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-semibold text-slate-800">{m.mode}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-700">
                      Score {m.similarityScore.toFixed(2)}
                    </span>
                  </div>

                  <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900">
                    {m.operator} — {m.serviceNumber}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {m.departureHub} ({m.originCode}) → {m.arrivalHub} ({m.destinationCode})
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-700">
                    <span>
                      {m.departureTime} → {m.arrivalTime}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>{m.durationLabel}</span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    Operating: {m.operatingDays} · {m.matchedReason}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <span className="font-mono font-semibold text-slate-900">
                    Typ. ₹{m.typicalFareInr.toLocaleString('en-IN')}
                  </span>
                  <a
                    href={m.bookingPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                  >
                    <span>Verify Live Seats</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
