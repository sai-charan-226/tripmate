import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Hotel,
  IndianRupee,
  MapPin,
  Plane,
  Route,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  HERO_PANORAMA_IMAGE,
  POPULAR_DESTINATIONS,
  type DestinationPreset,
} from '../data/destinations.ts';
import { startTripWorkflow } from '../services/api.ts';
import { useTripContext } from '../context/TripContext.tsx';
import {
  TransportFleetStrip,
  TransportLogoMark,
} from '../components/TransportLogo.tsx';

const SAMPLE_PROMPTS = [
  'Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000. I enjoy beaches, sightseeing, adventure, and local food.',
  '4-day cultural trip from Delhi to Jaipur for 2 people under ₹22,000 with forts and street food.',
  '5-day family trip from Bengaluru to Kerala backwaters for 4 people within ₹45,000.',
];

export function HomePage() {
  const navigate = useNavigate();
  const { registerTrip, setPrefillInput } = useTripContext();
  const [query, setQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleHeroSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      navigate('/planner');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await startTripWorkflow({ naturalLanguagePrompt: trimmed });
      registerTrip(res.record);
      navigate(`/planning/${res.threadId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not start travel planning. Please try the full form.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectDestination = (dest: DestinationPreset) => {
    setPrefillInput({
      destination: dest.name,
      budgetInr: dest.typicalBudgetInr,
      travelStyle: dest.style,
      naturalLanguagePrompt: dest.samplePrompt,
    });
    navigate('/planner');
  };

  return (
    <div className="bg-travel-canvas">
      {/* Hero Section with Atmospheric Background & Opening Panorama */}
      <section className="bg-hero-mesh relative overflow-hidden border-b border-slate-200/80">
        {/* Subtle Vector Contour Lines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 500"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          fill="none"
        >
          <path
            d="M-50 380 C 260 220, 520 460, 860 260 C 1020 170, 1140 190, 1260 120"
            stroke="#60A5FA"
            strokeWidth="1.2"
            strokeDasharray="6 6"
          />
          <path
            d="M-50 430 C 310 290, 590 480, 910 310 C 1070 225, 1170 230, 1260 180"
            stroke="#A78BFA"
            strokeWidth="1"
          />
        </svg>

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy & Natural Language Search */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="flex items-center gap-2.5">
                <TransportLogoMark size="sm" />
                <p className="text-xs font-medium tracking-wide text-blue-700">
                  Multi-Agent Travel Intelligence · INR Budget Optimization
                </p>
              </div>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.65rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                Your Smart AI Travel Companion
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Describe your dream trip in plain language. Five specialized AI agents collaborate to research flights, trains, buses, and ferries, uncover grounded stays, build day-by-day itineraries, and balance every rupee of your budget.
              </p>
              <div className="mt-4">
                <TransportFleetStrip />
              </div>

              <form onSubmit={handleHeroSubmit} className="mt-7">
                <div className="rounded-2xl border border-slate-200/90 bg-white p-2 shadow-lg shadow-blue-950/5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-start gap-2.5 px-3 py-2">
                      <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                      <textarea
                        rows={2}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="e.g., Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000..."
                        aria-label="Describe your travel request"
                        className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      <span>{submitting ? 'Starting Agents...' : 'Plan My Trip'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {error && (
                  <p className="mt-2 text-xs font-medium text-red-600">{error}</p>
                )}
              </form>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">Try a request:</span>
                {SAMPLE_PROMPTS.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setQuery(sample)}
                    className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-left text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70"
                  >
                    {idx === 0
                      ? 'Vijayawada → Goa (₹25k)'
                      : idx === 1
                        ? 'Delhi → Jaipur (₹22k)'
                        : 'Bengaluru → Kerala (₹45k)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Panorama Showcase Card */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="relative h-full min-h-[340px] overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 shadow-xl shadow-blue-950/10">
                <img
                  src={HERO_PANORAMA_IMAGE}
                  alt="Coastal ocean bay and cliffs at golden hour"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <div className="flex items-center gap-2 text-xs text-sky-200">
                    <span>Route Intelligence</span>
                    <span aria-hidden="true">·</span>
                    <span>Flights, Stays & INR Forecast</span>
                  </div>
                  <p className="mt-1.5 font-display text-xl font-semibold">
                    From natural prompt to complete itinerary in under 30 seconds
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-200">
                    <span>5 Coordinated AI Agents</span>
                    <span aria-hidden="true">·</span>
                    <span>Morning / Afternoon / Evening Splits</span>
                    <span aria-hidden="true">·</span>
                    <span>Recharts Budget Analytics</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Popular Destinations Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Popular Travel Corridors
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
              Select a curated destination to pre-fill the AI Trip Planner with realistic INR budgets and local highlights.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-blue-700 hover:text-blue-800"
          >
            <span>Explore all destinations</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_DESTINATIONS.map((dest) => (
            <div
              key={dest.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-shadow hover:shadow-lg hover:shadow-blue-950/5"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                {dest.image ? (
                  <img
                    src={dest.image}
                    alt={`${dest.name}, ${dest.region}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${dest.accentGradient} p-6 text-white`}
                  >
                    <Compass className="h-8 w-8 opacity-80" />
                    <div>
                      <p className="text-xs text-white/80">{dest.region}</p>
                      <p className="font-display text-2xl font-bold">{dest.name}</p>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <p className="text-xs text-slate-200">{dest.region}</p>
                  <h3 className="font-display text-xl font-bold">{dest.name}</h3>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                    <span>{dest.typicalDays} Days</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700">
                      ₹{dest.typicalBudgetInr.toLocaleString('en-IN')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{dest.bestSeason}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {dest.summary}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-xs font-medium text-violet-700">
                    {dest.style} Style
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectDestination(dest)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                  >
                    <span>Plan This Trip</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Capabilities Bento Grid */}
      <section className="border-y border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Built for transparent, realistic travel planning
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Every output clearly separates live API data, grounded web research, and estimated INR projections—never inventing bookings or availability.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-12">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-50/70 to-white p-7 md:col-span-7">
              <div>
                <div className="flex items-center gap-3 text-blue-700">
                  <Plane className="h-5 w-5" />
                  <span className="font-display text-sm font-semibold">
                    01. Multi-Modal Flight, Rail, Bus & Road Routing
                  </span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Flights, trains, buses, and live highway distances in one view
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Combines AviationStack air schedules with live OpenStreetMap + OSRM road distances, drive times, IRCTC rail corridors, intercity coaches, ferries, and last-mile transit options.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-4 border-t border-slate-200/70 pt-4 text-xs text-slate-600">
                <span>OSRM Live Road Routing</span>
                <span aria-hidden="true">·</span>
                <span>Rail, Bus & Ferry Corridors</span>
                <span aria-hidden="true">·</span>
                <span>Zero Fabricated Seats</span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-violet-50/70 to-white p-7 md:col-span-5">
              <div>
                <div className="flex items-center gap-3 text-violet-700">
                  <Hotel className="h-5 w-5" />
                  <span className="font-display text-sm font-semibold">
                    02. Grounded Hotel Discovery
                  </span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Source-linked stays matched to your budget
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Researches neighborhoods via Tavily and web grounding, classifying every stay as Within Budget, Value Pick, or Stretch with direct reference links.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 md:col-span-5">
              <div>
                <div className="flex items-center gap-3 text-blue-700">
                  <Route className="h-5 w-5" />
                  <span className="font-display text-sm font-semibold">
                    03. Paced Daily Schedules
                  </span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Morning, Afternoon & Evening blocks
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Clusters sights geographically to prevent impossible commutes, complete with dining picks, transit tips, and entry fee estimates.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/40 p-7 md:col-span-7">
              <div>
                <div className="flex items-center gap-3 text-violet-700">
                  <IndianRupee className="h-5 w-5" />
                  <span className="font-display text-sm font-semibold">
                    04. Interactive INR Budget Analytics
                  </span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Visual category breakdowns & cost-saving swaps
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Compare Flights, Accommodation, Food, Transport, and Activities against your target INR budget using interactive Recharts pie and bar charts, plus concrete recommendations to trim overspend.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/planner')}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Start Planning Now</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — 5-Agent Workflow */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How the 5-Agent Workflow Operates
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            Each planning request flows through a stateful, checkpointed graph—streaming live progress from every agent as it completes.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              step: '01',
              title: 'Travel Request Agent',
              desc: 'Parses origin, destination, dates, travellers, INR cap, and IATA airport codes.',
            },
            {
              step: '02',
              title: 'Flight Research Agent',
              desc: 'Queries AviationStack or provides transparent air & rail corridor guidance.',
            },
            {
              step: '03',
              title: 'Hotel Research Agent',
              desc: 'Finds grounded accommodation options with source links and nightly INR estimates.',
            },
            {
              step: '04',
              title: 'Itinerary Agent',
              desc: 'Builds realistic Morning, Afternoon & Evening schedules plus local dining picks.',
            },
            {
              step: '05',
              title: 'Budget & Tips Agent',
              desc: 'Balances total INR expenses against your budget and generates savings tips.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200/90 bg-white p-5"
            >
              <span className="font-mono text-xs font-semibold text-blue-600">
                Step {item.step}
              </span>
              <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
