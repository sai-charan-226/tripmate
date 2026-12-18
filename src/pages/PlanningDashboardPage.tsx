import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { fetchTripByThreadId } from '../services/api.ts';
import { useTripContext } from '../context/TripContext.tsx';
import type { TravelPlanRecord } from '../types/travel.ts';

export function PlanningDashboardPage() {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();
  const { registerTrip } = useTripContext();
  const [record, setRecord] = useState<TravelPlanRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!threadId) return;
    let closed = false;
    let source: EventSource | null = null;
    let pollTimer: number | null = null;

    const syncRecord = (next: TravelPlanRecord) => {
      setRecord(next);
      registerTrip(next);
      if (next.status === 'failed' && next.error) {
        setError(next.error);
      }
    };

    const startPollingFallback = () => {
      if (closed || pollTimer !== null) return;
      pollTimer = window.setInterval(async () => {
        try {
          const latest = await fetchTripByThreadId(threadId);
          if (closed) return;
          syncRecord(latest);
          if (latest.status === 'completed' || latest.status === 'failed') {
            if (pollTimer !== null) {
              window.clearInterval(pollTimer);
              pollTimer = null;
            }
          }
        } catch {
          // Keep retrying briefly until status resolves or component unmounts
        }
      }, 1500);
    };

    const loadInitial = async () => {
      try {
        const initial = await fetchTripByThreadId(threadId);
        if (!closed) {
          syncRecord(initial);
        }
      } catch {
        // SSE will handle or show error
      }
    };

    void loadInitial();

    try {
      source = new EventSource(`/api/trip/stream/${encodeURIComponent(threadId)}`);
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type: string;
            record?: TravelPlanRecord;
            error?: string;
          };
          if (payload.record && !closed) {
            syncRecord(payload.record);
          }
          if (payload.type === 'error' && payload.error && !closed) {
            setError(payload.error);
          }
          if (payload.type === 'done' || payload.type === 'error') {
            source?.close();
          }
        } catch {
          // Ignore malformed chunk
        }
      };

      source.onerror = async () => {
        source?.close();
        try {
          const latest = await fetchTripByThreadId(threadId);
          if (!closed) {
            syncRecord(latest);
            if (latest.status === 'running') {
              startPollingFallback();
            }
          }
        } catch {
          if (!closed) {
            setError('Lost connection to workflow stream.');
          }
        }
      };
    } catch {
      startPollingFallback();
    }

    return () => {
      closed = true;
      source?.close();
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
      }
    };
  }, [threadId, registerTrip]);

  const completedCount =
    record?.steps.filter((s) => s.status === 'completed').length ?? 0;
  const totalSteps = record?.steps.length ?? 5;
  const progressPct = Math.round((completedCount / totalSteps) * 100);

  return (
    <div className="bg-travel-canvas min-h-screen py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium text-blue-700">
                {record?.dataModeLabel || 'Multi-Agent Workflow Running'}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                AI Planning Dashboard
              </h1>
              {record?.request && (
                <p className="mt-1 text-sm text-slate-600">
                  {record.request.startingLocation} → {record.request.destination}{' '}
                  <span aria-hidden="true">·</span>{' '}
                  <span className="font-mono">
                    ₹{record.request.budgetInr.toLocaleString('en-IN')}
                  </span>
                </p>
              )}
            </div>

            <div className="text-left sm:text-right">
              <span className="font-mono text-2xl font-bold text-blue-700">
                {progressPct}%
              </span>
              <p className="text-xs text-slate-500">
                {completedCount} of {totalSteps} agents complete
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
              initial={{ width: '0%' }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          {error && (
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Five Agent Cards */}
          <div className="mt-8 space-y-3">
            {(record?.steps || []).map((step) => {
              const isRunning = step.status === 'running';
              const isDone = step.status === 'completed';
              const isErr = step.status === 'error';

              return (
                <div
                  key={step.id}
                  className={`flex items-start gap-4 rounded-xl border p-4 transition-colors ${
                    isRunning
                      ? 'border-blue-300 bg-blue-50/50'
                      : isDone
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : isErr
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {isRunning ? (
                      <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                    ) : isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : isErr ? (
                      <AlertCircle className="h-5 w-5 text-red-600" />
                    ) : (
                      <Clock className="h-5 w-5 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-slate-900">
                        0{step.stepNumber}. {step.title}
                      </h2>
                      <span
                        className={`text-xs font-medium ${
                          isRunning
                            ? 'text-blue-700'
                            : isDone
                              ? 'text-emerald-700'
                              : isErr
                                ? 'text-red-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {isRunning
                          ? 'In Progress'
                          : isDone
                            ? 'Completed'
                            : isErr
                              ? 'Failed'
                              : 'Queued'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {step.message}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions when done */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
            <button
              type="button"
              onClick={() => navigate('/planner')}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Planner
            </button>

            {record?.status === 'completed' && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/budget/${record.threadId}`)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Open Budget Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/trip/${record.threadId}`)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                >
                  <span>View Travel Results</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
