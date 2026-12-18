// Source: Google Maps Platform Code Assist
import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  type MapMouseEvent,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Crosshair,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Sparkles,
} from 'lucide-react';
import {
  checkAndDispatchQuotaError,
  GMP_ATTRIBUTION_ID,
  HAS_GOOGLE_MAPS_KEY,
} from '../lib/googleMaps.ts';
import { resolveCoordsToCityWithGoogleMaps } from '../services/googleCurrentLocation.ts';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface DiscoveredPlacePin {
  id: string;
  name: string;
  address: string;
  category: string;
  rating?: number | null;
  position: LatLngPoint;
}

export interface RouteSummary {
  distanceKm: number;
  durationMinutes: number;
  durationLabel: string;
  originLatLng?: LatLngPoint;
  destinationLatLng?: LatLngPoint;
}

interface GoogleTripMapProps {
  originLabel: string;
  destinationLabel: string;
  originCoords?: LatLngPoint | null;
  destinationCoords?: LatLngPoint | null;
  heightClassName?: string;
  enablePlacesExplorer?: boolean;
  enableCurrentLocationControls?: boolean;
  isOriginCurrentLocation?: boolean;
  detectingOrigin?: boolean;
  pickOriginMode?: boolean;
  onPickOriginModeChange?: (active: boolean) => void;
  onUseMyLocationClick?: () => void;
  onOriginPicked?: (picked: {
    city: string;
    label: string;
    coords: LatLngPoint;
    provider: string;
  }) => void;
  onRouteSummary?: (summary: RouteSummary) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function formatDurationMinutes(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
}

function serializeEndpoint(
  label: string,
  coords?: LatLngPoint | null,
): string {
  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
    return `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`;
  }
  return label.trim();
}

function InteractivePin({
  position,
  title,
  subtitle,
  badge,
  glyphText,
  background,
  borderColor,
  glyphColor,
}: {
  position: LatLngPoint;
  title: string;
  subtitle?: string;
  badge?: string;
  glyphText: string;
  background: string;
  borderColor: string;
  glyphColor: string;
}) {
  const [open, setOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin
          background={background}
          borderColor={borderColor}
          glyphColor={glyphColor}
          glyphText={glyphText}
          scale={1.15}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={240}
          onCloseClick={() => setOpen(false)}
        >
          <div className="p-0.5 text-slate-900">
            {badge && (
              <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                {badge}
              </p>
            )}
            <p className="font-display text-xs font-bold text-slate-900">
              {title}
            </p>
            {subtitle && (
              <p className="mt-1 text-[11px] leading-snug text-slate-600">
                {subtitle}
              </p>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function RouteComputeLayer({
  originLabel,
  destinationLabel,
  originCoords,
  destinationCoords,
  travelMode,
  onComputed,
  onStatusChange,
}: {
  originLabel: string;
  destinationLabel: string;
  originCoords?: LatLngPoint | null;
  destinationCoords?: LatLngPoint | null;
  travelMode: 'DRIVING' | 'WALKING';
  onComputed: (summary: RouteSummary) => void;
  onStatusChange: (state: { loading: boolean; note: string | null }) => void;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onComputedRef = useRef(onComputed);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onComputedRef.current = onComputed;
    onStatusChangeRef.current = onStatusChange;
  });

  const originKey = serializeEndpoint(originLabel, originCoords);
  const destinationKey = serializeEndpoint(destinationLabel, destinationCoords);

  const originLat = originCoords?.lat;
  const originLng = originCoords?.lng;
  const destLat = destinationCoords?.lat;
  const destLng = destinationCoords?.lng;

  const drawFallbackCorridor = () => {
    if (!map || !coreLib || !mapsLib) return;
    if (
      originLat === undefined ||
      originLng === undefined ||
      destLat === undefined ||
      destLng === undefined
    ) {
      return;
    }

    const originPt = { lat: originLat, lng: originLng };
    const destPt = { lat: destLat, lng: destLng };

    polylinesRef.current.forEach((p) => p.setMap(null));
    const line = new mapsLib.Polyline({
      path: [originPt, destPt],
      geodesic: true,
      strokeColor: '#6366f1',
      strokeOpacity: 0.75,
      strokeWeight: 3,
    });
    line.setMap(map);
    polylinesRef.current = [line];

    const bounds = new coreLib.LatLngBounds();
    bounds.extend(originPt);
    bounds.extend(destPt);
    map.fitBounds(bounds, 56);
  };

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onStatusChangeRef.current({ loading: false, note: null });
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onStatusChangeRef.current({ loading: false, note: null });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const originInput: string | google.maps.LatLngLiteral =
        originLat !== undefined && originLng !== undefined
          ? { lat: originLat, lng: originLng }
          : originLabel.trim();

      const destInput: string | google.maps.LatLngLiteral =
        destLat !== undefined && destLng !== undefined
          ? { lat: destLat, lng: destLng }
          : destinationLabel.trim();

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originInput,
        destination: destInput,
        travelMode: travelMode as google.maps.TravelModeString,
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'legs',
        ],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onStatusChangeRef.current({ loading: true, note: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          drawFallbackCorridor();
          onStatusChangeRef.current({
            loading: false,
            note: 'Direct air/sea corridor shown (no land road route).',
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: travelMode === 'DRIVING' ? '#2563eb' : '#7c3aed',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        const firstLeg = primaryRoute.legs?.[0];
        const startLoc = firstLeg?.startLocation;
        const endLoc = firstLeg?.endLocation;

        const originLatLng =
          startLoc && Number.isFinite(startLoc.lat) && Number.isFinite(startLoc.lng)
            ? { lat: startLoc.lat, lng: startLoc.lng }
            : originLat !== undefined && originLng !== undefined
              ? { lat: originLat, lng: originLng }
              : undefined;

        const destinationLatLng =
          endLoc && Number.isFinite(endLoc.lat) && Number.isFinite(endLoc.lng)
            ? { lat: endLoc.lat, lng: endLoc.lng }
            : destLat !== undefined && destLng !== undefined
              ? { lat: destLat, lng: destLng }
              : undefined;

        const distanceKm = Math.round((primaryRoute.distanceMeters ?? 0) / 1000);
        const durationMinutes = Math.round(
          (primaryRoute.durationMillis ?? 0) / 60000,
        );

        onStatusChangeRef.current({ loading: false, note: null });
        onComputedRef.current({
          distanceKm,
          durationMinutes,
          durationLabel: formatDurationMinutes(durationMinutes),
          originLatLng,
          destinationLatLng,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        checkAndDispatchQuotaError(err);
        drawFallbackCorridor();
        onStatusChangeRef.current({
          loading: false,
          note: 'Direct corridor pins shown (road route unavailable for this pair).',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    coreLib,
    mapsLib,
    map,
    originKey,
    destinationKey,
    originLabel,
    destinationLabel,
    originLat,
    originLng,
    destLat,
    destLng,
    travelMode,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function GoogleTripMapInner({
  originLabel,
  destinationLabel,
  originCoords,
  destinationCoords,
  heightClassName = 'h-[380px] sm:h-[420px]',
  enablePlacesExplorer = false,
  enableCurrentLocationControls = false,
  isOriginCurrentLocation = false,
  detectingOrigin = false,
  pickOriginMode,
  onPickOriginModeChange,
  onUseMyLocationClick,
  onOriginPicked,
  onRouteSummary,
}: GoogleTripMapProps) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const placesLib = useMapsLibrary('places');

  const [travelMode, setTravelMode] = useState<'DRIVING' | 'WALKING'>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeStatus, setRouteStatus] = useState<{
    loading: boolean;
    note: string | null;
  }>({ loading: false, note: null });

  const [internalPickMode, setInternalPickMode] = useState(false);
  const [resolvingMapClick, setResolvingMapClick] = useState(false);
  const [mapClickNote, setMapClickNote] = useState<string | null>(null);

  const [discoveredPlaces, setDiscoveredPlaces] = useState<DiscoveredPlacePin[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesNote, setPlacesNote] = useState<string | null>(null);
  const lastPlacesQueryRef = useRef<string | null>(null);

  const isPickMode =
    pickOriginMode !== undefined ? pickOriginMode : internalPickMode;
  const setPickMode = (next: boolean) => {
    if (onPickOriginModeChange) {
      onPickOriginModeChange(next);
    } else {
      setInternalPickMode(next);
    }
  };

  const resolvedOrigin = originCoords ?? routeSummary?.originLatLng ?? null;
  const resolvedDest =
    destinationCoords ?? routeSummary?.destinationLatLng ?? null;

  const defaultCenter: LatLngPoint = resolvedDest ??
    resolvedOrigin ?? { lat: 19.076, lng: 72.8777 };

  const prevOriginFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!map || !originCoords) return;
    const key = `${originCoords.lat.toFixed(5)},${originCoords.lng.toFixed(5)}:${isOriginCurrentLocation ? '1' : '0'}`;
    if (prevOriginFocusRef.current === key) return;
    prevOriginFocusRef.current = key;
    if (isOriginCurrentLocation) {
      map.panTo(originCoords);
      if (!resolvedDest) {
        map.setZoom(11);
      }
    }
  }, [map, originCoords, isOriginCurrentLocation, resolvedDest]);

  const handleMapClick = async (event: MapMouseEvent) => {
    if (!isPickMode || !event.detail.latLng || !onOriginPicked) return;
    const coords = {
      lat: event.detail.latLng.lat,
      lng: event.detail.latLng.lng,
    };
    setResolvingMapClick(true);
    setMapClickNote(null);

    try {
      const resolved = await resolveCoordsToCityWithGoogleMaps(
        coords.lat,
        coords.lng,
        placesLib,
      );
      if (resolved) {
        onOriginPicked({
          city: resolved.city,
          label: resolved.label,
          coords,
          provider: resolved.provider,
        });
      } else {
        const coordLabel = `${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)}`;
        onOriginPicked({
          city: coordLabel,
          label: coordLabel,
          coords,
          provider: 'Google Maps Pin',
        });
      }
      setPickMode(false);
      if (map) {
        map.panTo(coords);
      }
    } catch {
      setMapClickNote('Could not identify this point. Try clicking a nearby city.');
    } finally {
      setResolvingMapClick(false);
    }
  };

  const handleLoadNearbyPlaces = async () => {
    if (!placesLib || !destinationLabel.trim()) return;
    const queryKey = destinationLabel.trim().toLowerCase();
    if (lastPlacesQueryRef.current === queryKey && discoveredPlaces.length > 0) {
      if (map && resolvedDest) {
        map.panTo(resolvedDest);
        map.setZoom(12);
      }
      return;
    }

    setLoadingPlaces(true);
    setPlacesNote(null);
    lastPlacesQueryRef.current = queryKey;

    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: `top tourist attractions and stays in ${destinationLabel.trim()}`,
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'primaryTypeDisplayName',
        ],
        maxResultCount: 5,
        ...(resolvedDest
          ? {
              locationBias: {
                center: resolvedDest,
                radius: 25000,
              },
            }
          : {}),
      });

      const pins: DiscoveredPlacePin[] = (places ?? [])
        .filter((p) => p.location)
        .map((p, idx) => {
          const loc = p.location!;
          return {
            id: p.id || `place-${idx}`,
            name: p.displayName || 'Point of Interest',
            address: p.formattedAddress || destinationLabel,
            category: p.primaryTypeDisplayName || 'Attraction',
            rating: p.rating,
            position: {
              lat: typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat),
              lng: typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng),
            },
          };
        });

      setDiscoveredPlaces(pins);
      if (pins.length === 0) {
        setPlacesNote(`No additional Google Places found near ${destinationLabel}.`);
      } else if (map && coreLib) {
        const bounds = new coreLib.LatLngBounds();
        pins.forEach((pin) => bounds.extend(pin.position));
        if (resolvedDest) bounds.extend(resolvedDest);
        map.fitBounds(bounds, 56);
      }
    } catch (err: unknown) {
      checkAndDispatchQuotaError(err);
      setPlacesNote('Could not load Places API pins for this destination.');
    } finally {
      setLoadingPlaces(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-blue-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Google Maps Route & Location Explorer
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Interactive map powered by Google Maps JavaScript API, Routes API, and Places API (New).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['DRIVING', 'WALKING'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTravelMode(mode)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  travelMode === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'DRIVING' ? 'Drive Route' : 'Walk Route'}
              </button>
            ))}
          </div>

          {enableCurrentLocationControls && onUseMyLocationClick && (
            <button
              type="button"
              onClick={() => {
                setPickMode(false);
                onUseMyLocationClick();
              }}
              disabled={detectingOrigin}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
            >
              {detectingOrigin ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              <span>{detectingOrigin ? 'Locating...' : 'My Location'}</span>
            </button>
          )}

          {enableCurrentLocationControls && onOriginPicked && (
            <button
              type="button"
              onClick={() => setPickMode(!isPickMode)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isPickMode
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{isPickMode ? 'Click Map for Origin...' : 'Pick on Map'}</span>
            </button>
          )}

          {enablePlacesExplorer && (
            <button
              type="button"
              onClick={() => void handleLoadNearbyPlaces()}
              disabled={loadingPlaces || !placesLib}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
            >
              {loadingPlaces ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {discoveredPlaces.length > 0
                  ? `Focus ${discoveredPlaces.length} Places`
                  : 'Pin Destination Places'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Pick-on-Map Instruction Strip */}
      {(isPickMode || resolvingMapClick || mapClickNote) && (
        <div
          className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
            mapClickNote
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {resolvingMapClick ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            <span>
              {mapClickNote
                ? mapClickNote
                : resolvingMapClick
                  ? 'Identifying your selected Google Maps location...'
                  : 'Click anywhere on the Google Map below to set Pin A as your current starting location.'}
            </span>
          </span>
          {isPickMode && (
            <button
              type="button"
              onClick={() => setPickMode(false)}
              className="shrink-0 font-semibold underline"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Live Route Telemetry Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-700">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
            <Navigation className="h-3.5 w-3.5 text-blue-600" />
            <span>
              {originLabel || 'Origin'} → {destinationLabel || 'Destination'}
            </span>
          </span>
          {routeStatus.loading && (
            <span className="inline-flex items-center gap-1 text-blue-700">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Computing Google Route...</span>
            </span>
          )}
          {!routeStatus.loading && !routeStatus.note && routeSummary && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-blue-800">
                {routeSummary.distanceKm.toLocaleString('en-IN')} km
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-900">
                Est. {routeSummary.durationLabel} ({travelMode.toLowerCase()})
              </span>
            </>
          )}
          {!routeStatus.loading && routeStatus.note && (
            <span className="text-slate-600">{routeStatus.note}</span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span>
            {isOriginCurrentLocation ? 'Pin A: Current Location' : 'Pin A: Origin'}
          </span>
          <span>Pin B: Destination</span>
          {discoveredPlaces.length > 0 && <span>Pins 1–{discoveredPlaces.length}: Places</span>}
        </div>
      </div>

      {placesNote && (
        <p className="mt-2 text-xs text-amber-700">{placesNote}</p>
      )}

      {/* Map Viewport (CF2: explicit height required) */}
      <div
        className={`mt-3 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClassName} ${
          isPickMode ? 'cursor-crosshair ring-2 ring-emerald-500/60' : ''
        }`}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={defaultCenter}
          defaultZoom={6}
          gestureHandling="greedy"
          fullscreenControl
          streetViewControl={false}
          mapTypeControl={false}
          onClick={(e) => void handleMapClick(e)}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
        >
          <RouteComputeLayer
            originLabel={originLabel}
            destinationLabel={destinationLabel}
            originCoords={originCoords}
            destinationCoords={destinationCoords}
            travelMode={travelMode}
            onComputed={(summary) => {
              setRouteSummary(summary);
              onRouteSummary?.(summary);
            }}
            onStatusChange={setRouteStatus}
          />

          {resolvedOrigin && (
            <InteractivePin
              position={resolvedOrigin}
              title={originLabel || 'Starting Location'}
              badge={
                isOriginCurrentLocation
                  ? 'Current Location (Google Maps)'
                  : 'Own Location (Origin)'
              }
              subtitle={`${resolvedOrigin.lat.toFixed(4)}, ${resolvedOrigin.lng.toFixed(4)}`}
              glyphText="A"
              background={isOriginCurrentLocation ? '#0284c7' : '#2563eb'}
              borderColor={isOriginCurrentLocation ? '#0369a1' : '#1d4ed8'}
              glyphColor="#ffffff"
            />
          )}

          {resolvedDest && (
            <InteractivePin
              position={resolvedDest}
              title={destinationLabel || 'Destination'}
              badge="Trip Destination"
              subtitle={`${resolvedDest.lat.toFixed(4)}, ${resolvedDest.lng.toFixed(4)}`}
              glyphText="B"
              background="#7c3aed"
              borderColor="#5b21b6"
              glyphColor="#ffffff"
            />
          )}

          {discoveredPlaces.map((pin, idx) => (
            <InteractivePin
              key={pin.id}
              position={pin.position}
              title={pin.name}
              badge={`${pin.category}${pin.rating ? ` · ★ ${pin.rating}` : ''}`}
              subtitle={pin.address}
              glyphText={String(idx + 1)}
              background="#059669"
              borderColor="#047857"
              glyphColor="#ffffff"
            />
          ))}
        </GoogleMap>
      </div>
    </div>
  );
}

export function GoogleTripMap(props: GoogleTripMapProps) {
  if (!HAS_GOOGLE_MAPS_KEY) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 text-slate-900">
          <Compass className="h-5 w-5 text-blue-600" />
          <h2 className="font-display text-lg font-bold">
            Interactive Map Preview
          </h2>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          Google Maps API key is not active in this environment. Route coordinates continue via Open-Meteo, Photon, and OSRM Live Routing.
        </p>
      </div>
    );
  }

  return <GoogleTripMapInner {...props} />;
}
