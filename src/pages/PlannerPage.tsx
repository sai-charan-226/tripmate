import React, { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  IndianRupee,
  Loader2,
  LocateFixed,
  MapPin,
  Users,
} from 'lucide-react';
import { GoogleAutocompleteList } from '../components/GoogleAutocompleteList.tsx';
import { GoogleTripMap, type LatLngPoint } from '../components/GoogleTripMap.tsx';
import { ScheduledRoutesRagPanel } from '../components/ScheduledRoutesRagPanel.tsx';
import { useTripContext } from '../context/TripContext.tsx';
import { HAS_GOOGLE_MAPS_KEY } from '../lib/googleMaps.ts';
import {
  searchDestinationLocationsApi,
  searchOwnLocationsApi,
  startTripWorkflow,
  type LocationOption,
} from '../services/api.ts';
import { detectCurrentLocationWithGoogleMaps } from '../services/googleCurrentLocation.ts';
import type { TravelStyle } from '../types/travel.ts';

function GooglePlacesBridge({
  onReady,
}: {
  onReady: (lib: google.maps.PlacesLibrary | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });
  useEffect(() => {
    onReadyRef.current(placesLib);
  }, [placesLib]);
  return null;
}

const TRAVEL_STYLES: TravelStyle[] = [
  'Budget',
  'Adventure',
  'Relaxation',
  'Family',
  'Luxury',
  'Cultural',
];

const PREFERENCE_OPTIONS = [
  'Beaches',
  'Sightseeing',
  'Adventure',
  'Local Food',
  'Heritage & Temples',
  'Mountains & Nature',
  'Shopping & Bazaars',
  'Relaxation & Spa',
];

function getDefaultDates() {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const end = new Date(start);
  end.setDate(end.getDate() + 4);
  return {
    departure: start.toISOString().slice(0, 10),
    returnDate: end.toISOString().slice(0, 10),
  };
}

const DEFAULT_NL_PROMPT =
  'Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000. I enjoy beaches, sightseeing, adventure, and local food.';

export function PlannerPage() {
  const navigate = useNavigate();
  const { prefillInput, setPrefillInput, registerTrip } = useTripContext();

  const defaults = getDefaultDates();
  const [naturalLanguagePrompt, setNaturalLanguagePrompt] =
    useState(DEFAULT_NL_PROMPT);
  const [promptEdited, setPromptEdited] = useState(false);
  const [startingLocation, setStartingLocation] = useState('Vijayawada');
  const [destination, setDestination] = useState('Goa');
  const [departureDate, setDepartureDate] = useState(defaults.departure);
  const [returnDate, setReturnDate] = useState(defaults.returnDate);
  const [travellers, setTravellers] = useState(2);
  const [budgetInr, setBudgetInr] = useState(25000);
  const [travelStyle, setTravelStyle] = useState<TravelStyle>('Relaxation');
  const [preferences, setPreferences] = useState<string[]>([
    'Beaches',
    'Sightseeing',
    'Adventure',
    'Local Food',
  ]);
  const [customPref, setCustomPref] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [ownSuggestions, setOwnSuggestions] = useState<LocationOption[]>([]);
  const [showOwnDropdown, setShowOwnDropdown] = useState(false);
  const [ownProviderHint, setOwnProviderHint] = useState<string>(
    'Open-Meteo Geocoding API',
  );
  const [detectingOwn, setDetectingOwn] = useState(false);

  const [destSuggestions, setDestSuggestions] = useState<LocationOption[]>([]);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  const [destProviderHint, setDestProviderHint] = useState<string>(
    'Photon (Komoot) Location API',
  );

  const [originCoords, setOriginCoords] = useState<LatLngPoint | null>(null);
  const [destCoords, setDestCoords] = useState<LatLngPoint | null>(null);
  const [isOriginCurrentLocation, setIsOriginCurrentLocation] = useState(false);
  const [pickOriginMode, setPickOriginMode] = useState(false);
  const placesLibRef = useRef<google.maps.PlacesLibrary | null>(null);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const [committedMapRoute, setCommittedMapRoute] = useState<{
    origin: string;
    destination: string;
    originCoords: LatLngPoint | null;
    destinationCoords: LatLngPoint | null;
  }>({
    origin: 'Vijayawada',
    destination: 'Goa',
    originCoords: null,
    destinationCoords: null,
  });

  useEffect(() => {
    if (!prefillInput) return;
    const nextOrigin = prefillInput.startingLocation || 'Vijayawada';
    const nextDest = prefillInput.destination || 'Goa';
    if (prefillInput.destination) setDestination(prefillInput.destination);
    if (prefillInput.startingLocation)
      setStartingLocation(prefillInput.startingLocation);
    if (prefillInput.budgetInr) setBudgetInr(prefillInput.budgetInr);
    if (prefillInput.travelStyle) setTravelStyle(prefillInput.travelStyle);
    if (prefillInput.naturalLanguagePrompt) {
      setNaturalLanguagePrompt(prefillInput.naturalLanguagePrompt);
      setPromptEdited(true);
    }
    setOriginCoords(null);
    setDestCoords(null);
    setCommittedMapRoute({
      origin: nextOrigin,
      destination: nextDest,
      originCoords: null,
      destinationCoords: null,
    });
    setPrefillInput(null);
  }, [prefillInput, setPrefillInput]);

  // Debounced Own Location Search (Open-Meteo Geocoding API)
  useEffect(() => {
    if (!showOwnDropdown || startingLocation.trim().length < 2) {
      setOwnSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      searchOwnLocationsApi(startingLocation)
        .then((res) => {
          setOwnSuggestions(res.results);
          if (res.provider) setOwnProviderHint(res.provider);
        })
        .catch(() => setOwnSuggestions([]));
    }, 260);
    return () => clearTimeout(timer);
  }, [startingLocation, showOwnDropdown]);

  // Debounced Destination Search (Photon Komoot Location API)
  useEffect(() => {
    if (!showDestDropdown || destination.trim().length < 2) {
      setDestSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      searchDestinationLocationsApi(destination)
        .then((res) => {
          setDestSuggestions(res.results);
          if (res.provider) setDestProviderHint(res.provider);
        })
        .catch(() => setDestSuggestions([]));
    }, 260);
    return () => clearTimeout(timer);
  }, [destination, showDestDropdown]);

  // Resolve fallback coordinates for committedMapRoute so Pin A and Pin B always appear on the map
  useEffect(() => {
    let active = true;
    if (!committedMapRoute.originCoords && committedMapRoute.origin.trim().length >= 2) {
      searchOwnLocationsApi(committedMapRoute.origin)
        .then((res) => {
          if (!active || !res.results[0]) return;
          const top = res.results[0];
          setCommittedMapRoute((prev) =>
            prev.origin === committedMapRoute.origin && !prev.originCoords
              ? { ...prev, originCoords: { lat: top.lat, lng: top.lon } }
              : prev,
          );
        })
        .catch(() => {});
    }
    if (!committedMapRoute.destinationCoords && committedMapRoute.destination.trim().length >= 2) {
      searchDestinationLocationsApi(committedMapRoute.destination)
        .then((res) => {
          if (!active || !res.results[0]) return;
          const top = res.results[0];
          setCommittedMapRoute((prev) =>
            prev.destination === committedMapRoute.destination && !prev.destinationCoords
              ? { ...prev, destinationCoords: { lat: top.lat, lng: top.lon } }
              : prev,
          );
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [
    committedMapRoute.origin,
    committedMapRoute.destination,
    committedMapRoute.originCoords,
    committedMapRoute.destinationCoords,
  ]);

  const clearLocationError = (field: 'startingLocation' | 'destination') => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const applyResolvedOrigin = (
    city: string,
    coords: LatLngPoint,
    provider: string,
    fromCurrentLocation = false,
  ) => {
    setStartingLocation(city);
    setOriginCoords(coords);
    setOwnProviderHint(provider);
    setIsOriginCurrentLocation(fromCurrentLocation);
    setShowOwnDropdown(false);
    clearLocationError('startingLocation');
    setCommittedMapRoute((prev) => ({
      ...prev,
      origin: city,
      originCoords: coords,
    }));
  };

  const handleDetectMyLocation = async () => {
    setDetectingOwn(true);
    clearLocationError('startingLocation');

    try {
      const detected = await detectCurrentLocationWithGoogleMaps(
        placesLibRef.current,
      );
      applyResolvedOrigin(
        detected.city,
        detected.coords,
        detected.provider,
        true,
      );
    } catch (err) {
      if (HAS_GOOGLE_MAPS_KEY) {
        setPickOriginMode(true);
        mapSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
      setErrors((prev) => ({
        ...prev,
        startingLocation:
          err instanceof Error
            ? err.message
            : 'Unable to auto-detect location. Pick your current city on Google Maps below or type it.',
      }));
    } finally {
      setDetectingOwn(false);
    }
  };

  const togglePreference = (pref: string) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref],
    );
  };

  const addCustomPreference = () => {
    const trimmed = customPref.trim();
    if (!trimmed) return;
    if (!preferences.includes(trimmed)) {
      setPreferences((prev) => [...prev, trimmed]);
    }
    setCustomPref('');
  };

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (!startingLocation.trim()) {
      nextErrors.startingLocation = 'Starting location is required.';
    }
    if (!destination.trim()) {
      nextErrors.destination = 'Destination is required.';
    }
    if (!departureDate) {
      nextErrors.departureDate = 'Departure date is required.';
    }
    if (!returnDate) {
      nextErrors.returnDate = 'Return date is required.';
    } else if (departureDate && returnDate < departureDate) {
      nextErrors.returnDate = 'Return date must be on or after departure date.';
    }
    if (!travellers || travellers < 1 || travellers > 20) {
      nextErrors.travellers = 'Travellers must be between 1 and 20.';
    }
    if (!budgetInr || budgetInr < 1000) {
      nextErrors.budgetInr = 'Budget must be at least ₹1,000 INR.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const hasEditedDefaultForm =
        startingLocation.trim() !== 'Vijayawada' ||
        destination.trim() !== 'Goa' ||
        Number(travellers) !== 2 ||
        Number(budgetInr) !== 25000 ||
        departureDate !== defaults.departure ||
        returnDate !== defaults.returnDate;
      const effectivePrompt =
        !promptEdited &&
        naturalLanguagePrompt.trim() === DEFAULT_NL_PROMPT &&
        hasEditedDefaultForm
          ? ''
          : naturalLanguagePrompt.trim();

      const response = await startTripWorkflow({
        naturalLanguagePrompt: effectivePrompt,
        startingLocation: startingLocation.trim(),
        destination: destination.trim(),
        departureDate,
        returnDate,
        travellers: Number(travellers),
        budgetInr: Number(budgetInr),
        travelStyle,
        preferences,
      });
      registerTrip(response.record);
      navigate(`/planning/${response.threadId}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Failed to launch AI planning workflow. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-travel-canvas min-h-screen py-10">
      {HAS_GOOGLE_MAPS_KEY && (
        <GooglePlacesBridge
          onReady={(lib) => {
            placesLibRef.current = lib;
          }}
        />
      )}
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            AI Trip Planner
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Enter a natural-language request or configure your exact route, dates, travellers, and INR budget below.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          {/* Natural Language Request Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <label
              htmlFor="nl-prompt"
              className="block font-display text-sm font-semibold text-slate-900"
            >
              Natural-Language Travel Request
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Describe anything extra—preferred pace, food tastes, or places you want included.
            </p>
            <textarea
              id="nl-prompt"
              rows={3}
              value={naturalLanguagePrompt}
              onChange={(e) => {
                setNaturalLanguagePrompt(e.target.value);
                setPromptEdited(true);
              }}
              placeholder='Example: "Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000."'
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Structured Form Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              Trip Parameters
            </h2>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="startingLocation"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Starting Location (Own Location)
                  </label>
                  <button
                    type="button"
                    onClick={handleDetectMyLocation}
                    disabled={detectingOwn}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-60"
                  >
                    {detectingOwn ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <LocateFixed className="h-3 w-3" />
                    )}
                    <span>{detectingOwn ? 'Detecting...' : 'Use My Location'}</span>
                  </button>
                </div>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="startingLocation"
                    type="text"
                    value={startingLocation}
                    onFocus={() => setShowOwnDropdown(true)}
                    onBlur={() => {
                      setTimeout(() => setShowOwnDropdown(false), 180);
                      if (startingLocation.trim().length >= 2) {
                        setCommittedMapRoute((prev) => ({
                          ...prev,
                          origin: startingLocation.trim(),
                          originCoords,
                        }));
                      }
                    }}
                    onChange={(e) => {
                      setStartingLocation(e.target.value);
                      setOriginCoords(null);
                      setIsOriginCurrentLocation(false);
                      clearLocationError('startingLocation');
                      setShowOwnDropdown(true);
                    }}
                    placeholder="e.g., Vijayawada"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Source: {ownProviderHint}
                    {HAS_GOOGLE_MAPS_KEY && !ownProviderHint.includes('Google')
                      ? ' + Google Places (New)'
                      : ''}
                  </span>
                  {HAS_GOOGLE_MAPS_KEY && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickOriginMode(true);
                        mapSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'center',
                        });
                      }}
                      className="shrink-0 font-medium text-emerald-700 hover:underline"
                    >
                      Pick on Google Map
                    </button>
                  )}
                </div>
                {showOwnDropdown &&
                  startingLocation.trim().length >= 2 &&
                  (HAS_GOOGLE_MAPS_KEY || ownSuggestions.length > 0) && (
                    <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                      {HAS_GOOGLE_MAPS_KEY && (
                        <li>
                          <GoogleAutocompleteList
                            query={startingLocation}
                            enabled={showOwnDropdown}
                            onSelect={(res) => {
                              setStartingLocation(res.name);
                              setOriginCoords(res.coords);
                              setIsOriginCurrentLocation(false);
                              setOwnProviderHint('Google Places API (New)');
                              clearLocationError('startingLocation');
                              setShowOwnDropdown(false);
                              setCommittedMapRoute((prev) => ({
                                ...prev,
                                origin: res.name,
                                originCoords: res.coords,
                              }));
                            }}
                          />
                        </li>
                      )}
                      {ownSuggestions.length > 0 && (
                        <li className="bg-slate-50 px-3.5 py-1 text-[10px] font-semibold text-slate-500">
                          Open-Meteo Geocoding API
                        </li>
                      )}
                      {ownSuggestions.map((item, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onMouseDown={() => {
                              const coords = { lat: item.lat, lng: item.lon };
                              setStartingLocation(item.city);
                              setOriginCoords(coords);
                              setOwnProviderHint(item.provider);
                              clearLocationError('startingLocation');
                              setShowOwnDropdown(false);
                              setCommittedMapRoute((prev) => ({
                                ...prev,
                                origin: item.city,
                                originCoords: coords,
                              }));
                            }}
                            className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-blue-50"
                          >
                            <span className="font-medium text-slate-900">
                              {item.label}
                            </span>
                            <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                              Open-Meteo
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                {errors.startingLocation && (
                  <p className="mt-1 text-xs text-red-600">{errors.startingLocation}</p>
                )}
              </div>

              <div className="relative">
                <label
                  htmlFor="destination"
                  className="block text-xs font-medium text-slate-700"
                >
                  Destination
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
                  <input
                    id="destination"
                    type="text"
                    value={destination}
                    onFocus={() => setShowDestDropdown(true)}
                    onBlur={() => {
                      setTimeout(() => setShowDestDropdown(false), 180);
                      if (destination.trim().length >= 2) {
                        setCommittedMapRoute((prev) => ({
                          ...prev,
                          destination: destination.trim(),
                          destinationCoords: destCoords,
                        }));
                      }
                    }}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setDestCoords(null);
                      clearLocationError('destination');
                      setShowDestDropdown(true);
                    }}
                    placeholder="e.g., Goa"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Source: {destProviderHint}
                  {HAS_GOOGLE_MAPS_KEY ? ' + Google Places (New)' : ''}
                </p>
                {showDestDropdown &&
                  destination.trim().length >= 2 &&
                  (HAS_GOOGLE_MAPS_KEY || destSuggestions.length > 0) && (
                    <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                      {HAS_GOOGLE_MAPS_KEY && (
                        <li>
                          <GoogleAutocompleteList
                            query={destination}
                            enabled={showDestDropdown}
                            onSelect={(res) => {
                              setDestination(res.name);
                              setDestCoords(res.coords);
                              setDestProviderHint('Google Places API (New)');
                              clearLocationError('destination');
                              setShowDestDropdown(false);
                              setCommittedMapRoute((prev) => ({
                                ...prev,
                                destination: res.name,
                                destinationCoords: res.coords,
                              }));
                            }}
                          />
                        </li>
                      )}
                      {destSuggestions.length > 0 && (
                        <li className="bg-slate-50 px-3.5 py-1 text-[10px] font-semibold text-slate-500">
                          Photon (Komoot) Location API
                        </li>
                      )}
                      {destSuggestions.map((item, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onMouseDown={() => {
                              const coords = { lat: item.lat, lng: item.lon };
                              setDestination(item.city);
                              setDestCoords(coords);
                              setDestProviderHint(item.provider);
                              clearLocationError('destination');
                              setShowDestDropdown(false);
                              setCommittedMapRoute((prev) => ({
                                ...prev,
                                destination: item.city,
                                destinationCoords: coords,
                              }));
                            }}
                            className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-violet-50"
                          >
                            <span className="font-medium text-slate-900">
                              {item.label}
                            </span>
                            <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                              Photon
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                {errors.destination && (
                  <p className="mt-1 text-xs text-red-600">{errors.destination}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="departureDate"
                  className="block text-xs font-medium text-slate-700"
                >
                  Departure Date
                </label>
                <div className="relative mt-1.5">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="departureDate"
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {errors.departureDate && (
                  <p className="mt-1 text-xs text-red-600">{errors.departureDate}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="returnDate"
                  className="block text-xs font-medium text-slate-700"
                >
                  Return Date
                </label>
                <div className="relative mt-1.5">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="returnDate"
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {errors.returnDate && (
                  <p className="mt-1 text-xs text-red-600">{errors.returnDate}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="travellers"
                  className="block text-xs font-medium text-slate-700"
                >
                  Number of Travellers
                </label>
                <div className="relative mt-1.5">
                  <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="travellers"
                    type="number"
                    min={1}
                    max={20}
                    value={travellers}
                    onChange={(e) => setTravellers(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 font-mono text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {errors.travellers && (
                  <p className="mt-1 text-xs text-red-600">{errors.travellers}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="budgetInr"
                  className="block text-xs font-medium text-slate-700"
                >
                  Total Budget (INR)
                </label>
                <div className="relative mt-1.5">
                  <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="budgetInr"
                    type="number"
                    min={1000}
                    step={500}
                    value={budgetInr}
                    onChange={(e) => setBudgetInr(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 font-mono text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {errors.budgetInr && (
                  <p className="mt-1 text-xs text-red-600">{errors.budgetInr}</p>
                )}
              </div>
            </div>

            {/* Travel Style */}
            <div className="mt-6">
              <span className="block text-xs font-medium text-slate-700">
                Travel Style
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                {TRAVEL_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setTravelStyle(style)}
                    className={`whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      travelStyle === style
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            {/* Preferences */}
            <div className="mt-6">
              <span className="block text-xs font-medium text-slate-700">
                Travel Preferences
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {PREFERENCE_OPTIONS.map((pref) => {
                  const selected = preferences.includes(pref);
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => togglePreference(pref)}
                      className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-violet-600 bg-violet-50 text-violet-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {pref}
                    </button>
                  );
                })}
                {preferences
                  .filter((p) => !PREFERENCE_OPTIONS.includes(p))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => togglePreference(custom)}
                      className="whitespace-nowrap rounded-lg border border-violet-600 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700"
                    >
                      {custom} ×
                    </button>
                  ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={customPref}
                  onChange={(e) => setCustomPref(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomPreference();
                    }
                  }}
                  placeholder="Add custom preference (e.g., Water Sports, Photography)"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomPreference}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {submitError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Your plan will be processed live across all 5 specialized TripMate AI agents.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <span>{submitting ? 'Launching Agents...' : 'Generate My Trip'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        <div ref={mapSectionRef} className="mt-8 space-y-6">
          <GoogleTripMap
            originLabel={committedMapRoute.origin}
            destinationLabel={committedMapRoute.destination}
            originCoords={committedMapRoute.originCoords}
            destinationCoords={committedMapRoute.destinationCoords}
            heightClassName="h-[340px]"
            enableCurrentLocationControls
            isOriginCurrentLocation={isOriginCurrentLocation}
            detectingOrigin={detectingOwn}
            pickOriginMode={pickOriginMode}
            onPickOriginModeChange={setPickOriginMode}
            onUseMyLocationClick={() => void handleDetectMyLocation()}
            onOriginPicked={(picked) =>
              applyResolvedOrigin(picked.city, picked.coords, picked.provider, true)
            }
          />

          <ScheduledRoutesRagPanel
            origin={startingLocation}
            destination={destination}
            compact
          />
        </div>
      </div>
    </div>
  );
}
