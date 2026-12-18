import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Compass, Search } from 'lucide-react';
import { POPULAR_DESTINATIONS, type DestinationPreset } from '../data/destinations.ts';
import { useTripContext } from '../context/TripContext.tsx';
import { startTripWorkflow } from '../services/api.ts';
import type { TravelStyle } from '../types/travel.ts';

const STYLES: Array<'All' | TravelStyle> = [
  'All',
  'Relaxation',
  'Adventure',
  'Cultural',
  'Family',
  'Luxury',
  'Budget',
];

export function ExplorePage() {
  const navigate = useNavigate();
  const { setPrefillInput, registerTrip } = useTripContext();
  const [selectedStyle, setSelectedStyle] = useState<'All' | TravelStyle>('All');
  const [search, setSearch] = useState('');
  const [maxBudget, setMaxBudget] = useState<number>(100000);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return POPULAR_DESTINATIONS.filter((d) => {
      const matchesStyle = selectedStyle === 'All' || d.style === selectedStyle;
      const matchesSearch =
        !search.trim() ||
        d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.region.toLowerCase().includes(search.toLowerCase()) ||
        d.highlights.some((h) => h.toLowerCase().includes(search.toLowerCase()));
      const matchesBudget = d.typicalBudgetInr <= maxBudget;
      return matchesStyle && matchesSearch && matchesBudget;
    });
  }, [selectedStyle, search, maxBudget]);

  const openInPlanner = (dest: DestinationPreset) => {
    setPrefillInput({
      destination: dest.name,
      budgetInr: dest.typicalBudgetInr,
      travelStyle: dest.style,
      naturalLanguagePrompt: dest.samplePrompt,
    });
    navigate('/planner');
  };

  const quickGenerate = async (dest: DestinationPreset) => {
    setLaunchError(null);
    setLaunchingId(dest.id);
    try {
      const res = await startTripWorkflow({
        naturalLanguagePrompt: dest.samplePrompt,
        destination: dest.name,
        budgetInr: dest.typicalBudgetInr,
        travelStyle: dest.style,
      });
      registerTrip(res.record);
      navigate(`/planning/${res.threadId}`);
    } catch (err) {
      setLaunchError(
        err instanceof Error
          ? err.message
          : 'Unable to start instant trip plan. Please try again.',
      );
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <div className="bg-travel-canvas min-h-screen py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Explore Destinations
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Filter by travel style or INR budget ceiling, customize in the AI Planner, or generate an instant 5-agent itinerary.
          </p>
        </div>

        {/* Filter Bar */}
        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => setSelectedStyle(style)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedStyle === style
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {style}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city or highlight..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none sm:w-56"
              />
            </div>

            <div className="flex items-center gap-3">
              <label
                htmlFor="budget-slider"
                className="whitespace-nowrap text-xs font-medium text-slate-600"
              >
                Max Budget:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  ₹{maxBudget.toLocaleString('en-IN')}
                </span>
              </label>
              <input
                id="budget-slider"
                type="range"
                min={15000}
                max={100000}
                step={5000}
                value={maxBudget}
                onChange={(e) => setMaxBudget(Number(e.target.value))}
                className="w-28 accent-blue-600"
              />
            </div>
          </div>
        </div>

        {launchError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {launchError}
          </div>
        )}

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-slate-900">
              No destinations match those filters
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Try raising your INR budget cap or resetting the travel style filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedStyle('All');
                setSearch('');
                setMaxBudget(100000);
              }}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((dest) => (
              <div
                key={dest.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="relative aspect-[4/3] bg-slate-100">
                  {dest.image ? (
                    <img
                      src={dest.image}
                      alt={dest.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${dest.accentGradient} p-6 text-white`}
                    >
                      <Compass className="h-8 w-8 opacity-85" />
                      <div>
                        <p className="text-xs text-white/80">{dest.region}</p>
                        <p className="font-display text-2xl font-bold">{dest.name}</p>
                      </div>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-xs text-slate-200">{dest.region}</p>
                    <h2 className="font-display text-xl font-bold">{dest.name}</h2>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{dest.style}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dest.typicalDays} Days</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-800">
                        ₹{dest.typicalBudgetInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm text-slate-600">{dest.summary}</p>
                    <ul className="mt-3 space-y-1 text-xs text-slate-600">
                      {dest.highlights.map((h) => (
                        <li key={h}>· {h}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => openInPlanner(dest)}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Customize
                    </button>
                    <button
                      type="button"
                      disabled={launchingId === dest.id}
                      onClick={() => void quickGenerate(dest)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-60"
                    >
                      <span>
                        {launchingId === dest.id ? 'Starting...' : 'Instant Plan'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
