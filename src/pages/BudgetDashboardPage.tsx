import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, IndianRupee, TrendingDown } from 'lucide-react';
import { useTripContext } from '../context/TripContext.tsx';
import { fetchTripByThreadId } from '../services/api.ts';
import type { TravelPlanRecord } from '../types/travel.ts';

const CHART_COLORS = ['#2563EB', '#7C3AED', '#0EA5E9', '#6366F1', '#14B8A6'];

const formatInr = (val: number) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

export function BudgetDashboardPage() {
  const { threadId } = useParams<{ threadId?: string }>();
  const navigate = useNavigate();
  const { savedTrips, activeTrip, setActiveTrip } = useTripContext();
  const [selectedTrip, setSelectedTrip] = useState<TravelPlanRecord | null>(null);
  const [loading, setLoading] = useState(false);

  const completedTrips = savedTrips.filter((t) => Boolean(t.budget));

  useEffect(() => {
    if (threadId) {
      setLoading(true);
      fetchTripByThreadId(threadId)
        .then((data) => {
          setSelectedTrip(data);
          setActiveTrip(data);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
      return;
    }

    if (activeTrip?.budget) {
      setSelectedTrip(activeTrip);
    } else if (completedTrips.length > 0) {
      setSelectedTrip(completedTrips[0]);
    }
  }, [threadId, activeTrip, savedTrips.length]);

  if (loading) {
    return (
      <div className="bg-travel-canvas min-h-screen py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (!selectedTrip || !selectedTrip.budget) {
    return (
      <div className="bg-travel-canvas min-h-screen py-16">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <IndianRupee className="mx-auto h-10 w-10 text-blue-600" />
          <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">
            No Budget Data Yet
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Generate a travel plan first to inspect interactive INR cost distribution, category comparisons, and savings recommendations.
          </p>
          <button
            type="button"
            onClick={() => navigate('/planner')}
            className="mt-5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white"
          >
            Plan a Trip
          </button>
        </div>
      </div>
    );
  }

  const { budget, request } = selectedTrip;
  const pieData = [
    { name: 'Flights', value: budget.categories.flights },
    { name: 'Hotels', value: budget.categories.accommodation },
    { name: 'Food', value: budget.categories.food },
    { name: 'Transport', value: budget.categories.transportation },
    { name: 'Activities', value: budget.categories.activities },
  ];

  const comparisonData = [
    {
      category: 'Flights',
      Estimated: budget.categories.flights,
      Recommended: budget.recommendedTargets.flights,
    },
    {
      category: 'Hotels',
      Estimated: budget.categories.accommodation,
      Recommended: budget.recommendedTargets.accommodation,
    },
    {
      category: 'Food',
      Estimated: budget.categories.food,
      Recommended: budget.recommendedTargets.food,
    },
    {
      category: 'Transport',
      Estimated: budget.categories.transportation,
      Recommended: budget.recommendedTargets.transportation,
    },
    {
      category: 'Activities',
      Estimated: budget.categories.activities,
      Recommended: budget.recommendedTargets.activities,
    },
  ];

  const overallBarData = [
    {
      label: 'Trip Total (INR)',
      TargetBudget: budget.targetBudgetInr,
      EstimatedCost: budget.estimatedTotalInr,
    },
  ];

  return (
    <div className="bg-travel-canvas min-h-screen py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header & Trip Switcher */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Link
              to={`/trip/${selectedTrip.threadId}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Travel Plan</span>
            </Link>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              INR Budget Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {request.startingLocation} → {request.destination} · {request.durationDays}{' '}
              Days · {request.travellers} Traveller(s)
            </p>
          </div>

          {completedTrips.length > 1 && (
            <div>
              <label
                htmlFor="trip-select"
                className="block text-xs font-medium text-slate-600"
              >
                Select Saved Trip
              </label>
              <select
                id="trip-select"
                value={selectedTrip.threadId}
                onChange={(e) => navigate(`/budget/${e.target.value}`)}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {completedTrips.map((t) => (
                  <option key={t.threadId} value={t.threadId}>
                    {t.request.startingLocation} → {t.request.destination} (
                    {t.request.departureDate})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Top KPI Strip */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              Estimated Total Cost
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900">
              {formatInr(budget.estimatedTotalInr)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Target Budget</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700">
              {formatInr(budget.targetBudgetInr)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              {budget.withinBudget ? 'Estimated Savings' : 'Budget Overrun'}
            </p>
            <p
              className={`mt-1.5 font-mono text-2xl font-bold ${
                budget.withinBudget ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {formatInr(Math.abs(budget.varianceInr))}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Per-Person Cost</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-violet-700">
              {formatInr(budget.perPersonInr)}
            </p>
          </div>
        </div>

        {/* Category Figures */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {pieData.map((item, i) => (
            <div
              key={item.name}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs text-slate-500">{item.name} Expenses</p>
              <p
                className="mt-1 font-mono text-lg font-bold"
                style={{ color: CHART_COLORS[i] }}
              >
                {formatInr(item.value)}
              </p>
            </div>
          ))}
        </div>

        {/* Charts Grid */}
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Pie Chart: Expense Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Expense Distribution
            </h2>
            <p className="text-xs text-slate-500">Share of total estimated INR spend</p>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {pieData.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatInr(Number(value))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Bar Chart: Category Comparison */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Category Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Estimated cost vs recommended allocation in INR
            </p>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip formatter={(value) => formatInr(Number(value))} />
                  <Legend />
                  <Bar
                    dataKey="Estimated"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="Recommended"
                    fill="#A78BFA"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Budget vs Estimated Visualization */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Budget vs Estimated Cost
            </h2>
            <p className="text-xs text-slate-500">
              Total target budget compared to projected spend
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overallBarData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => formatInr(Number(value))} />
                  <Legend />
                  <Bar
                    dataKey="TargetBudget"
                    name="Target Budget"
                    fill="#7C3AED"
                    radius={[0, 6, 6, 0]}
                  />
                  <Bar
                    dataKey="EstimatedCost"
                    name="Estimated Cost"
                    fill="#2563EB"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Cost Saving Suggestions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5 text-emerald-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Ways to Reduce Expenses
              </h2>
            </div>
            <div className="mt-4 space-y-3">
              {budget.costSavingSuggestions.map((tip, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {tip.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{tip.detail}</p>
                  </div>
                  <div className="shrink-0 font-mono text-sm font-bold text-emerald-700">
                    Save ~{formatInr(tip.potentialSavingsInr)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
