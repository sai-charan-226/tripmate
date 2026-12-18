import { useEffect } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { useGoogleAutocomplete } from '../hooks/useGoogleAutocomplete.ts';
import type { LatLngPoint } from './GoogleTripMap.tsx';

interface GoogleAutocompleteListProps {
  query: string;
  enabled: boolean;
  regionBias?: string;
  onSelect: (result: {
    name: string;
    formattedAddress: string;
    coords: LatLngPoint | null;
  }) => void;
}

export function GoogleAutocompleteList({
  query,
  enabled,
  regionBias,
  onSelect,
}: GoogleAutocompleteListProps) {
  const { suggestions, isLoading, error, fetchPlaceDetails } =
    useGoogleAutocomplete(query, enabled, {
      ...(regionBias ? { region: regionBias.toUpperCase() } : {}),
      language: 'en',
    });

  useEffect(() => {
    if (error) {
      console.warn('Google Places Autocomplete fallback to Open-Meteo/Photon:', error.message);
    }
  }, [error]);

  if (!enabled || query.trim().length < 2) return null;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2 text-[11px] text-slate-500">
        <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
        <span>Searching Google Places (New)...</span>
      </div>
    );
  }

  // Silently defer to Open-Meteo / Photon suggestions below if Google Places returns an error or empty list
  if (error || suggestions.length === 0) return null;

  return (
    <div className="border-b border-slate-100">
      <div className="bg-blue-50/60 px-3.5 py-1 text-[10px] font-semibold text-blue-800">
        Google Places API (New)
      </div>
      {suggestions.slice(0, 4).map((suggestion) => {
        const pred = suggestion.placePrediction;
        if (!pred) return null;
        const primaryText = pred.mainText?.text || pred.text.text;
        const secondaryText = pred.secondaryText?.text || '';
        return (
          <button
            key={pred.placeId || pred.text.text}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              void fetchPlaceDetails(suggestion).then((details) => {
                if (details) {
                  onSelect({
                    name: details.name,
                    formattedAddress: details.formattedAddress,
                    coords: { lat: details.lat, lng: details.lng },
                  });
                } else {
                  onSelect({
                    name: primaryText,
                    formattedAddress: pred.text.text,
                    coords: null,
                  });
                }
              });
            }}
            className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-blue-50"
          >
            <span className="flex items-center gap-2 font-medium text-slate-900">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span>
                {primaryText}
                {secondaryText && (
                  <span className="ml-1 font-normal text-slate-500">
                    · {secondaryText}
                  </span>
                )}
              </span>
            </span>
            <span className="ml-2 shrink-0 text-[10px] font-medium text-blue-700">
              Google Places
            </span>
          </button>
        );
      })}
    </div>
  );
}
