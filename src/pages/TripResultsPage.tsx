import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookmarkCheck,
  Bus,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Hotel,
  IndianRupee,
  Info,
  MapPin,
  MessageSquare,
  Navigation,
  Plane,
  Ship,
  Train,
  Utensils,
} from 'lucide-react';
import { HERO_PANORAMA_IMAGE, POPULAR_DESTINATIONS } from '../data/destinations.ts';
import { GoogleTripMap } from '../components/GoogleTripMap.tsx';
import { ScheduledRoutesRagPanel } from '../components/ScheduledRoutesRagPanel.tsx';
import { useTripContext } from '../context/TripContext.tsx';
import { fetchTripByThreadId, setTripSavedState } from '../services/api.ts';
import type { TransportMode, TravelPlanRecord } from '../types/travel.ts';

function pickDestinationImage(destination: string): string {
  const lower = destination.toLowerCase();
  const match = POPULAR_DESTINATIONS.find(
    (d) => d.image && lower.includes(d.id),
  );
  return match?.image || HERO_PANORAMA_IMAGE;
}

export function TripResultsPage() {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();
  const { setActiveTrip, registerTrip, setChatOpen } = useTripContext();
  const [trip, setTrip] = useState<TravelPlanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({
    1: true,
    2: true,
  });
  const [transportFilter, setTransportFilter] = useState<'All' | TransportMode>('All');

  useEffect(() => {
    if (!threadId) return;
    let active = true;
    setLoading(true);
    fetchTripByThreadId(threadId)
      .then((data) => {
        if (!active) return;
        if (data.status === 'running') {
          navigate(`/planning/${threadId}`, { replace: true });
          return;
        }
        setTrip(data);
        setActiveTrip(data);
        registerTrip(data);
      })
      .catch(() => {
        if (active) setError('Could not load this travel plan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [threadId, navigate, setActiveTrip, registerTrip]);

  const toggleDay = (dayNumber: number) => {
    setExpandedDays((prev) => ({ ...prev, [dayNumber]: !prev[dayNumber] }));
  };

  const toggleSave = async () => {
    if (!trip) return;
    try {
      const updated = await setTripSavedState(trip.threadId, !trip.saved);
      setTrip(updated);
      registerTrip(updated);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="bg-travel-canvas min-h-screen py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="bg-travel-canvas min-h-screen py-16">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="font-display text-xl font-bold text-slate-900">
            Travel Plan Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error || 'This itinerary may have been deleted or expired.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/planner')}
            className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Create New Trip
          </button>
        </div>
      </div>
    );
  }

  const { request, flights, groundTransport, hotels, itinerary, budget } = trip;
  const heroImg = pickDestinationImage(request.destination);

  const availableModes: Array<'All' | TransportMode> = groundTransport
    ? [
        'All',
        ...Array.from(new Set(groundTransport.options.map((o) => o.mode))),
      ]
    : ['All'];

  const filteredTransport = groundTransport
    ? groundTransport.options.filter(
        (o) => transportFilter === 'All' || o.mode === transportFilter,
      )
    : [];

  const renderTransportIcon = (mode: TransportMode) => {
    switch (mode) {
      case 'Train':
        return <Train className="h-4 w-4 text-blue-600" />;
      case 'Bus':
        return <Bus className="h-4 w-4 text-violet-600" />;
      case 'Car / Cab':
        return <Car className="h-4 w-4 text-sky-600" />;
      case 'Ferry / Boat':
        return <Ship className="h-4 w-4 text-teal-600" />;
      default:
        return <Navigation className="h-4 w-4 text-indigo-600" />;
    }
  };

  return (
    <div className="bg-travel-canvas min-h-screen pb-20">
      {/* 1. Trip Overview Banner */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-slate-900 text-white">
        <img
          src={heroImg}
          alt={request.destination}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/35" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200">
                <span>{trip.dataModeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{request.travelStyle} Style</span>
                <span aria-hidden="true">·</span>
                <span>
                  {request.departureDate} to {request.returnDate}
                </span>
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {request.startingLocation} to {request.destination}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-200 sm:text-base">
                {itinerary?.overview || request.summary}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-200">
                <span>{request.durationDays} Days</span>
                <span aria-hidden="true">·</span>
                <span>{request.travellers} Traveller(s)</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  Target Budget: ₹{request.budgetInr.toLocaleString('en-IN')}
                </span>
                {budget && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-sky-300">
                      Est. Total: ₹{budget.estimatedTotalInr.toLocaleString('en-IN')}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleSave}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
              >
                <BookmarkCheck className="h-4 w-4" />
                <span>{trip.saved ? 'Saved to Trips' : 'Save Trip'}</span>
              </button>
              <Link
                to={`/budget/${trip.threadId}`}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-blue-50"
              >
                <IndianRupee className="h-4 w-4 text-blue-600" />
                <span>Budget Analytics</span>
              </Link>
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Refine with AI Chat</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-10 px-4 pt-10 sm:px-6 lg:px-8">
        {/* 2. Flight Information */}
        {flights && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <Plane className="h-5 w-5 text-blue-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Flight Information
                </h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  flights.sourceType === 'verified_live'
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {flights.sourceLabel}
              </span>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{flights.disclaimer}</span>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="pb-3 pr-4">Airline & Flight</th>
                    <th className="pb-3 pr-4">Departure</th>
                    <th className="pb-3 pr-4">Arrival</th>
                    <th className="pb-3 pr-4">Duration</th>
                    <th className="pb-3 pr-4">Status / Verification</th>
                    <th className="pb-3 text-right">Est. Fare / Person</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {flights.flights.map((f, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-slate-900">{f.airline}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {f.flightNumber}
                          {f.ragDocId && (
                            <span className="ml-1.5 text-violet-700">
                              · {f.ragDocId}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {f.departureIata} · {f.departureTime}
                        </div>
                        <div className="text-xs text-slate-500">
                          {f.departureAirport}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {f.arrivalIata} · {f.arrivalTime}
                        </div>
                        <div className="text-xs text-slate-500">
                          {f.arrivalAirport}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        {f.durationLabel}
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        <div
                          className={
                            f.isLiveVerified
                              ? 'font-semibold text-emerald-700'
                              : 'font-medium text-slate-700'
                          }
                        >
                          {f.status}
                        </div>
                        {f.operatingDays && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {f.operatingDays}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 text-right font-mono text-xs font-semibold text-slate-900">
                        {f.estimatedFareInrPerPerson
                          ? `~₹${f.estimatedFareInrPerPerson.toLocaleString('en-IN')}`
                          : 'Check airline'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {flights.alternativeTransitNote && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                Alternative Transit: {flights.alternativeTransitNote}
              </p>
            )}
          </section>
        )}

        {/* 2A. Interactive Google Map, Routes & Places Explorer */}
        <GoogleTripMap
          originLabel={request.startingLocation}
          destinationLabel={request.destination}
          originCoords={
            groundTransport?.originCoords
              ? {
                  lat: groundTransport.originCoords.lat,
                  lng: groundTransport.originCoords.lon,
                }
              : null
          }
          destinationCoords={
            groundTransport?.destinationCoords
              ? {
                  lat: groundTransport.destinationCoords.lat,
                  lng: groundTransport.destinationCoords.lon,
                }
              : null
          }
          heightClassName="h-[400px]"
          enablePlacesExplorer
        />

        {/* 2B. Other Transportations: Trains, Buses, Live Road Route, Ferries & Local Transit */}
        {groundTransport && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <Train className="h-5 w-5 text-violet-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Other Transportations (Rail, Bus, Road & Local Transit)
                </h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  groundTransport.roadRoute?.isLiveVerified
                    ? 'text-emerald-700'
                    : 'text-blue-700'
                }`}
              >
                {groundTransport.sourceLabel}
              </span>
            </div>

            {groundTransport.roadRoute && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-slate-700">
                  <span className="font-semibold text-blue-800">
                    {groundTransport.roadRoute.provider}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Road Distance:{' '}
                    <strong className="font-mono text-slate-900">
                      {groundTransport.roadRoute.distanceKm.toLocaleString('en-IN')} km
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Est. Drive Time:{' '}
                    <strong className="font-mono text-slate-900">
                      {groundTransport.roadRoute.durationLabel}
                    </strong>
                  </span>
                </div>
                {groundTransport.originCoords && groundTransport.destinationCoords && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>
                      Origin: {groundTransport.originCoords.provider} (
                      <span className="font-mono">
                        {groundTransport.originCoords.lat.toFixed(2)},{' '}
                        {groundTransport.originCoords.lon.toFixed(2)}
                      </span>
                      )
                    </span>
                    <span aria-hidden="true">→</span>
                    <span>
                      Destination: {groundTransport.destinationCoords.provider} (
                      <span className="font-mono">
                        {groundTransport.destinationCoords.lat.toFixed(2)},{' '}
                        {groundTransport.destinationCoords.lon.toFixed(2)}
                      </span>
                      )
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{groundTransport.disclaimer}</span>
            </div>

            {/* Mode Filter Tabs */}
            <div className="mt-5 flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 w-fit">
              {availableModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTransportFilter(mode)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    transportFilter === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {filteredTransport.map((opt, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {renderTransportIcon(opt.mode)}
                        <div>
                          <span className="text-xs font-semibold text-blue-700">
                            {opt.mode}
                          </span>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {opt.operatorOrService}
                          </h3>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          opt.isLiveVerified
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {opt.sourceLabel}
                      </span>
                    </div>

                    <p className="mt-2 text-xs font-medium text-slate-700">
                      {opt.routeNameOrNumber}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {opt.departureHub} → {opt.arrivalHub}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span>
                        Duration:{' '}
                        <strong className="font-mono text-slate-900">
                          {opt.durationLabel}
                        </strong>
                      </span>
                      {opt.distanceKm && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{opt.distanceKm} km</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{opt.operatingDays || opt.frequencyOrSchedule}</span>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                      {opt.notes}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      Est. ~₹{opt.estimatedFareInrPerPerson.toLocaleString('en-IN')}{' '}
                      / person
                    </span>
                    <a
                      href={opt.bookingOrSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      <span>Check Schedule / Route</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {groundTransport.localCommuteTips.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  Last-Mile & Local Mobility Tips
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {groundTransport.localCommuteTips.map((tip, i) => (
                    <li key={i}>· {tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* 2C. Interactive Scheduled Routes RAG Checker */}
        <ScheduledRoutesRagPanel
          origin={request.startingLocation}
          destination={request.destination}
          initialResult={trip.scheduledRoutesRag}
        />

        {/* 3. Hotel Recommendations */}
        {hotels && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <Hotel className="h-5 w-5 text-violet-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Hotel Recommendations
                </h2>
              </div>
              <span className="text-xs font-semibold text-violet-700">
                {hotels.sourceLabel}
              </span>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
              <span>{hotels.disclaimer}</span>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {hotels.hotels.map((hotel, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          {hotel.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {hotel.area} · {hotel.location}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          hotel.budgetFit === 'Stretch'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {hotel.budgetFit}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      {hotel.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                      {hotel.highlights.map((hl, i) => (
                        <span key={hl}>
                          {i > 0 && <span className="mr-2">·</span>}
                          {hl}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                    <div className="font-mono text-xs text-slate-800">
                      {hotel.estimatedPricePerNightInr
                        ? `~₹${hotel.estimatedPricePerNightInr.toLocaleString('en-IN')}/night`
                        : 'Check live tariff'}
                      {hotel.totalEstimatedStayInr && (
                        <span className="ml-2 text-slate-500">
                          (Est. ₹{hotel.totalEstimatedStayInr.toLocaleString('en-IN')} stay)
                        </span>
                      )}
                    </div>

                    <a
                      href={hotel.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      <span>{hotel.sourceTitle || 'View Source'}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Day-by-Day Itinerary */}
        {itinerary && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <Compass className="h-5 w-5 text-blue-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Day-by-Day Itinerary
                </h2>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const all: Record<number, boolean> = {};
                    itinerary.days.forEach((d) => {
                      all[d.dayNumber] = true;
                    });
                    setExpandedDays(all);
                  }}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Expand All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setExpandedDays({})}
                  className="text-xs font-medium text-slate-600 hover:underline"
                >
                  Collapse All
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {itinerary.days.map((day) => {
                const open = Boolean(expandedDays[day.dayNumber]);
                return (
                  <div
                    key={day.dayNumber}
                    className="overflow-hidden rounded-xl border border-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => toggleDay(day.dayNumber)}
                      className="flex w-full items-center justify-between gap-4 bg-slate-50/70 px-5 py-4 text-left hover:bg-slate-100/70"
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold text-blue-700">
                          {day.dateLabel}
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
                          {day.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          Est. ₹{day.dailyEstimatedCostInr.toLocaleString('en-IN')}
                        </span>
                        {open ? (
                          <ChevronUp className="h-4 w-4 text-slate-500" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-500" />
                        )}
                      </div>
                    </button>

                    {open && (
                      <div className="divide-y divide-slate-100 bg-white px-5 py-4">
                        {[
                          { label: 'Morning', slot: day.morning },
                          { label: 'Afternoon', slot: day.afternoon },
                          { label: 'Evening', slot: day.evening },
                        ].map(({ label, slot }) => (
                          <div
                            key={label}
                            className="grid gap-2 py-3 first:pt-0 last:pb-2 sm:grid-cols-12"
                          >
                            <div className="sm:col-span-2">
                              <span className="font-display text-xs font-bold text-slate-900">
                                {label}
                              </span>
                              <p className="text-xs text-slate-500">{slot.duration}</p>
                            </div>
                            <div className="sm:col-span-8">
                              <p className="text-sm font-medium text-slate-900">
                                {slot.activity}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {slot.place} · Tip: {slot.travelTip}
                              </p>
                            </div>
                            <div className="text-left font-mono text-xs font-semibold text-slate-700 sm:col-span-2 sm:text-right">
                              ~₹{slot.estimatedCostInr.toLocaleString('en-IN')}
                            </div>
                          </div>
                        ))}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-slate-700">
                          <div className="flex items-center gap-2">
                            <Utensils className="h-3.5 w-3.5 text-violet-600" />
                            <span>
                              Dining Pick: <strong>{day.diningPick.name}</strong> (
                              {day.diningPick.cuisine})
                            </span>
                          </div>
                          <span className="font-mono font-semibold">
                            ~₹{day.diningPick.approxCostForGroupInr.toLocaleString('en-IN')}{' '}
                            for group
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. Tourist Attractions */}
        {itinerary?.attractions && itinerary.attractions.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <MapPin className="h-5 w-5 text-blue-600" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Tourist Attractions
              </h2>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {itinerary.attractions.map((attr, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{attr.category}</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {attr.entryFeeInr > 0
                        ? `~₹${attr.entryFeeInr} entry`
                        : 'Free Entry'}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-bold text-slate-900">
                    {attr.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {attr.description}
                  </p>
                  <p className="mt-3 text-xs font-medium text-blue-700">
                    Best time: {attr.bestTime} · {attr.location}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 6 & 7. Budget Summary & Personalised Recommendations */}
        {budget && (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Estimated Budget
                </h2>
                <Link
                  to={`/budget/${trip.threadId}`}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Full Charts →
                </Link>
              </div>

              <div className="mt-4 flex items-baseline justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-500">Estimated Total</p>
                  <p className="font-mono text-2xl font-bold text-slate-900">
                    ₹{budget.estimatedTotalInr.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Target Budget</p>
                  <p className="font-mono text-base font-semibold text-slate-700">
                    ₹{budget.targetBudgetInr.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                {[
                  ['Flights / Transit', budget.categories.flights],
                  ['Accommodation', budget.categories.accommodation],
                  ['Food & Dining', budget.categories.food],
                  ['Local Transportation', budget.categories.transportation],
                  ['Activities & Entry', budget.categories.activities],
                ].map(([label, val]) => (
                  <div key={String(label)} className="flex justify-between">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      ₹{Number(val).toLocaleString('en-IN')}
                    </dd>
                  </div>
                ))}
              </dl>

              <p
                className={`mt-4 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  budget.withinBudget
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {budget.withinBudget
                  ? `Under target budget by ₹${budget.varianceInr.toLocaleString('en-IN')} (₹${budget.perPersonInr.toLocaleString('en-IN')}/person).`
                  : `Exceeds target budget by ₹${Math.abs(budget.varianceInr).toLocaleString('en-IN')}. See savings swaps on the Budget Dashboard.`}
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Personalised Recommendations
              </h2>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {budget.personalisedRecommendations.map((rec, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 p-4">
                    <span className="text-xs font-semibold text-violet-700">
                      {rec.category}
                    </span>
                    <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
                      {rec.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {rec.detail}
                    </p>
                  </div>
                ))}
              </div>

              {budget.packingChecklist.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Recommended Packing Checklist
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    {budget.packingChecklist.map((item) => (
                      <span key={item}>· {item}</span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
