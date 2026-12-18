import type { FlightItem } from '../../src/types/travel.ts';

interface AviationStackFlight {
  flight_status?: string;
  airline?: { name?: string };
  flight?: { iata?: string; number?: string };
  departure?: {
    airport?: string;
    iata?: string;
    scheduled?: string;
  };
  arrival?: {
    airport?: string;
    iata?: string;
    scheduled?: string;
  };
}

export async function fetchLiveFlightsFromAviationStack(
  depIata: string,
  arrIata: string,
): Promise<{ available: boolean; flights: FlightItem[]; error?: string }> {
  const apiKey = process.env.AVIATIONSTACK_API_KEY?.trim();
  if (!apiKey) {
    return {
      available: false,
      flights: [],
      error: 'AVIATIONSTACK_API_KEY is not configured',
    };
  }

  try {
    const url = `http://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(
      apiKey,
    )}&dep_iata=${encodeURIComponent(depIata)}&arr_iata=${encodeURIComponent(
      arrIata,
    )}&limit=6`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        available: false,
        flights: [],
        error: `AviationStack returned HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as {
      data?: AviationStackFlight[];
      error?: { message?: string };
    };

    if (payload.error) {
      return {
        available: false,
        flights: [],
        error: payload.error.message || 'AviationStack API error',
      };
    }

    const rawFlights = payload.data ?? [];
    if (rawFlights.length === 0) {
      return {
        available: false,
        flights: [],
        error: `No live AviationStack flights returned for ${depIata} -> ${arrIata}`,
      };
    }

    const flights: FlightItem[] = rawFlights.slice(0, 5).map((item) => {
      const depTime = item.departure?.scheduled
        ? new Date(item.departure.scheduled).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Scheduled';
      const arrTime = item.arrival?.scheduled
        ? new Date(item.arrival.scheduled).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Scheduled';

      return {
        airline: item.airline?.name || 'Commercial Carrier',
        flightNumber: item.flight?.iata || item.flight?.number || 'N/A',
        departureAirport: item.departure?.airport || depIata,
        departureIata: item.departure?.iata || depIata,
        departureTime: depTime,
        arrivalAirport: item.arrival?.airport || arrIata,
        arrivalIata: item.arrival?.iata || arrIata,
        arrivalTime: arrTime,
        status: item.flight_status || 'scheduled',
        durationLabel: 'Live Schedule',
        isLiveVerified: true,
      };
    });

    return { available: true, flights };
  } catch (err) {
    return {
      available: false,
      flights: [],
      error: err instanceof Error ? err.message : 'AviationStack request failed',
    };
  }
}
