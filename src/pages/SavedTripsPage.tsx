import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  IndianRupee,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { useTripContext } from '../context/TripContext.tsx';

export function SavedTripsPage() {
  const navigate = useNavigate();
  const { savedTrips, setActiveTrip, setChatOpen, removeTrip } = useTripContext();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleContinueConversation = (tripId: string) => {
    const found = savedTrips.find((t) => t.threadId === tripId);
    if (!found) return;
    setActiveTrip(found);
    navigate(`/trip/${found.threadId}`);
    setChatOpen(true);
  };

  return (
    <div className="bg-travel-canvas min-h-screen py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              Saved Trips
            </h1>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Reopen previous travel plans, inspect INR budgets, or continue conversations with full itinerary context.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/planner')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <span>Plan New Trip</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {savedTrips.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Bookmark className="mx-auto h-10 w-10 text-blue-600" />
            <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
              No saved trips yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Once you generate a trip in the AI Planner, it appears here so you can reopen itineraries, compare budgets, or continue chatting anytime.
            </p>
            <button
              type="button"
              onClick={() => navigate('/planner')}
              className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Launch AI Trip Planner
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {savedTrips.map((trip) => (
              <div
                key={trip.threadId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{trip.request.travelStyle}</span>
                    <span className="font-mono">
                      {trip.request.departureDate} → {trip.request.returnDate}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-xl font-bold text-slate-900">
                    {trip.request.startingLocation} → {trip.request.destination}
                  </h2>

                  <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                    {trip.itinerary?.overview || trip.request.summary}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span>{trip.request.durationDays} Days</span>
                    <span aria-hidden="true">·</span>
                    <span>{trip.request.travellers} Travellers</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-slate-900">
                      ₹
                      {(
                        trip.budget?.estimatedTotalInr ?? trip.request.budgetInr
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/trip/${trip.threadId}`)}
                      className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Open Trip
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/budget/${trip.threadId}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <IndianRupee className="h-3.5 w-3.5" />
                      <span>Budget</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleContinueConversation(trip.threadId)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>
                        Continue Chat ({trip.conversations?.length ?? 0})
                      </span>
                    </button>

                    {confirmDeleteId === trip.threadId ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            void removeTrip(trip.threadId);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-red-600 px-2.5 py-2 text-xs font-semibold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 px-2 py-2 text-xs text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(trip.threadId)}
                        aria-label={`Delete trip to ${trip.request.destination}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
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
