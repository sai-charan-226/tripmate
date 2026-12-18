import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { fetchHealth } from '../services/api.ts';
import type { HealthResponse } from '../types/travel.ts';

export function AboutPage() {
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => {});
  }, []);

  return (
    <div className="bg-travel-canvas min-h-screen py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <p className="text-xs font-semibold text-blue-700">
            Architecture & Data Transparency
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
            About TripMate AI
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
            TripMate AI orchestrates five specialized travel agents through a stateful workflow graph to transform natural-language travel ideas into grounded itineraries, hotel recommendations, flight corridor insights, and Indian Rupee (₹) budget plans.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 text-blue-700">
                <ShieldCheck className="h-5 w-5" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Honest Data Labeling Policy
                </h2>
              </div>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>
                  <strong>Verified Live Data:</strong> Displayed only when AviationStack returns active flight legs.
                </li>
                <li>
                  <strong>Scheduled Routes RAG:</strong> Flight, train, bus, and ferry timetables are retrieved via vector similarity over indexed route corridors and cited by Document ID; always confirm live seats on operator portals.
                </li>
                <li>
                  <strong>Research-Based Recommendations:</strong> Hotel suggestions include real web/Tavily reference links and never claim unverified room availability.
                </li>
                <li>
                  <strong>Estimated Expenses:</strong> All INR budget forecasts are itemized transparently and never passed off as guaranteed quotes.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 text-violet-700">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Active Provider Configuration
                </h2>
              </div>
              {health ? (
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Active AI Engine</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {health.providers.activeAiEngine.toUpperCase()}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">AviationStack Flights</dt>
                    <dd className="font-medium text-slate-800">
                      {health.providers.aviationStackConfigured
                        ? 'Configured (Live)'
                        : 'Route Guidance Mode'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Own Location API</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {health.providers.ownLocationApi}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Destination Location API</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {health.providers.destinationLocationApi}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Google Maps Platform</dt>
                    <dd className="text-right font-medium text-blue-700">
                      {health.providers.googleMapsConfigured
                        ? health.providers.googleMapsServices ||
                          'Maps JS, Places (New), Routes API'
                        : 'Fallback Mode'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Road Routing Engine</dt>
                    <dd className="text-right font-medium text-emerald-700">
                      {health.providers.osrmLiveRouting
                        ? 'Google Routes API + OSRM Live'
                        : 'Google Routes API'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Scheduled Routes RAG</dt>
                    <dd className="text-right font-medium text-blue-700">
                      {health.providers.ragScheduledRoutes}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Tavily / Web Grounding</dt>
                    <dd className="font-medium text-slate-800">
                      {health.providers.tavilyConfigured
                        ? 'Tavily Search Active'
                        : health.providers.geminiConfigured
                          ? 'Google Search Grounding'
                          : 'Demo Research'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Checking configuration...
                </p>
              )}
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Interactive maps and location autocomplete use Google Maps Platform and are subject to the{' '}
                <a
                  href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline hover:text-blue-900"
                >
                  Google Maps End User Additional Terms
                </a>{' '}
                and{' '}
                <a
                  href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline hover:text-blue-900"
                >
                  Google Privacy Policy
                </a>
                .
              </p>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-100 pt-6">
            <button
              type="button"
              onClick={() => navigate('/planner')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white"
            >
              <span>Start Planning a Trip</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
