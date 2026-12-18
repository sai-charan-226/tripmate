import { AGENT_PROMPTS } from '../prompts/agentPrompts.ts';
import {
  getActiveAiEngine,
  invokeStructuredAgent,
} from '../services/llmService.ts';
import { fetchLiveFlightsFromAviationStack } from '../services/aviationService.ts';
import { researchDestinationHotels } from '../services/tavilyService.ts';
import {
  fetchOsrmRoadRoute,
  researchMultiModalTransit,
} from '../services/transportService.ts';
import {
  resolveDestinationCoords,
  resolveOwnLocationCoords,
} from '../services/locationService.ts';
import { retrieveScheduledRoutes } from '../rag/scheduledRoutesRag.ts';
import type {
  BudgetBreakdown,
  FlightResearchOutput,
  HotelResearchOutput,
  ItineraryOutput,
  MultiModalTransportOutput,
  ParsedTravelRequest,
  RoadRouteInfo,
  TravelStyle,
  TripInputRequest,
} from '../../src/types/travel.ts';

const CITY_TO_IATA: Record<string, string> = {
  vijayawada: 'VGA',
  goa: 'GOI',
  hyderabad: 'HYD',
  delhi: 'DEL',
  'new delhi': 'DEL',
  mumbai: 'BOM',
  bengaluru: 'BLR',
  bangalore: 'BLR',
  chennai: 'MAA',
  kolkata: 'CCU',
  jaipur: 'JAI',
  kochi: 'COK',
  cochin: 'COK',
  thiruvananthapuram: 'TRV',
  alleppey: 'COK',
  munnar: 'COK',
  kerala: 'COK',
  manali: 'KUU',
  shimla: 'SLV',
  udaipur: 'UDR',
  varanasi: 'VNS',
  agra: 'AGR',
  leh: 'IXL',
  ladakh: 'IXL',
  port: 'IXZ',
  andaman: 'IXZ',
  pune: 'PNQ',
  ahmedabad: 'AMD',
  visakhapatnam: 'VTZ',
  tirupati: 'TIR',
  bali: 'DPS',
  dubai: 'DXB',
  singapore: 'SIN',
  bangkok: 'BKK',
  phuket: 'HKT',
  tokyo: 'HND',
  paris: 'CDG',
  london: 'LHR',
};

function guessIata(city: string): string {
  const normalized = city.trim().toLowerCase();
  for (const [key, code] of Object.entries(CITY_TO_IATA)) {
    if (normalized.includes(key)) return code;
  }
  return normalized.replace(/[^a-z]/g, '').slice(0, 3).toUpperCase() || 'DEL';
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) {
    const base = new Date();
    base.setDate(base.getDate() + 14 + days);
    return base.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function defaultStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

function computeDurationDays(start: string, end: string): number {
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 5;
  const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, Math.min(14, diff));
}

function demoParseRequest(input: TripInputRequest): ParsedTravelRequest {
  const prompt = input.naturalLanguagePrompt || '';
  const fromMatch = prompt.match(/from\s+([a-zA-Z\s]+?)\s+to\s+/i);
  const toMatch = prompt.match(/to\s+([a-zA-Z\s]+?)(?:\s+for|\s+within|\s+in|\.|,|$)/i);
  const daysMatch = prompt.match(/(\d+)\s*-?\s*day/i);
  const peopleMatch = prompt.match(/(\d+)\s*(?:people|persons|travellers|travelers|adults|guests)/i);
  const budgetMatch = prompt.match(/(?:₹|rs\.?|inr)\s*([\d,]+)/i);

  const startingLocation =
    input.startingLocation?.trim() || fromMatch?.[1]?.trim() || 'Hyderabad';
  const destination =
    input.destination?.trim() || toMatch?.[1]?.trim() || 'Goa';
  const durationDays =
    input.departureDate && input.returnDate
      ? computeDurationDays(input.departureDate, input.returnDate)
      : daysMatch
        ? Math.max(1, Math.min(14, Number(daysMatch[1])))
        : 5;

  const departureDate = input.departureDate || defaultStartDate();
  const returnDate = input.returnDate || addDays(departureDate, durationDays - 1);
  const travellers =
    input.travellers && input.travellers > 0
      ? input.travellers
      : peopleMatch
        ? Math.max(1, Number(peopleMatch[1]))
        : 2;
  const budgetInr =
    input.budgetInr && input.budgetInr > 0
      ? input.budgetInr
      : budgetMatch
        ? Number(budgetMatch[1].replace(/,/g, ''))
        : 30000;

  const preferences =
    input.preferences && input.preferences.length > 0
      ? input.preferences
      : ['Sightseeing', 'Local Food', 'Culture'];

  const travelStyle: TravelStyle = input.travelStyle || 'Relaxation';

  return {
    startingLocation,
    destination,
    departureDate,
    returnDate,
    durationDays,
    travellers,
    budgetInr,
    preferences,
    travelStyle,
    needsClarification: false,
    clarificationQuestions: [],
    originIata: guessIata(startingLocation),
    destinationIata: guessIata(destination),
    summary: `${durationDays}-day ${travelStyle.toLowerCase()} trip from ${startingLocation} to ${destination} for ${travellers} traveller(s) with a target budget of ₹${budgetInr.toLocaleString('en-IN')}.`,
  };
}

// AGENT 1: Travel Request Agent
export async function runTravelRequestAgent(
  input: TripInputRequest,
): Promise<{ parsed: ParsedTravelRequest; engine: 'groq' | 'gemini' | 'demo' }> {
  const activeEngine = getActiveAiEngine();
  if (activeEngine === 'demo') {
    return { parsed: demoParseRequest(input), engine: 'demo' };
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const prompt = `Today's date is ${today}.
Parse and normalize this travel planning input into structured JSON.
Whenever explicit structured fields are provided below (not "Not specified"), treat them as authoritative over any conflicting details in the natural-language text:
Natural language prompt: ${input.naturalLanguagePrompt || 'None provided'}
Structured fields:
- startingLocation: ${input.startingLocation || 'Not specified'}
- destination: ${input.destination || 'Not specified'}
- departureDate: ${input.departureDate || 'Not specified'}
- returnDate: ${input.returnDate || 'Not specified'}
- travellers: ${input.travellers ?? 'Not specified'}
- budgetInr: ${input.budgetInr ?? 'Not specified'}
- preferences: ${JSON.stringify(input.preferences || [])}
- travelStyle: ${input.travelStyle || 'Not specified'}

Return JSON with exact keys:
{
  "startingLocation": string,
  "destination": string,
  "departureDate": "YYYY-MM-DD",
  "returnDate": "YYYY-MM-DD",
  "durationDays": number,
  "travellers": number,
  "budgetInr": number,
  "preferences": string[],
  "travelStyle": "Budget" | "Adventure" | "Relaxation" | "Family" | "Luxury" | "Cultural",
  "needsClarification": boolean,
  "clarificationQuestions": string[],
  "originIata": string (3-letter uppercase IATA),
  "destinationIata": string (3-letter uppercase IATA),
  "summary": string
}`;

    const { data, engine } = await invokeStructuredAgent<ParsedTravelRequest>(
      AGENT_PROMPTS.travelRequestAgent,
      prompt,
    );

    const safeDuration = Math.max(
      1,
      Math.min(14, Number(data.durationDays) || computeDurationDays(data.departureDate, data.returnDate)),
    );

    return {
      parsed: {
        startingLocation: data.startingLocation || input.startingLocation || 'Hyderabad',
        destination: data.destination || input.destination || 'Goa',
        departureDate: data.departureDate || defaultStartDate(),
        returnDate: data.returnDate || addDays(data.departureDate || defaultStartDate(), safeDuration - 1),
        durationDays: safeDuration,
        travellers: Math.max(1, Number(data.travellers) || 2),
        budgetInr: Math.max(2000, Number(data.budgetInr) || 25000),
        preferences: Array.isArray(data.preferences) && data.preferences.length > 0 ? data.preferences : ['Sightseeing', 'Local Food'],
        travelStyle: data.travelStyle || 'Relaxation',
        needsClarification: Boolean(data.needsClarification),
        clarificationQuestions: Array.isArray(data.clarificationQuestions) ? data.clarificationQuestions : [],
        originIata: (data.originIata || guessIata(data.startingLocation || '')).toUpperCase().slice(0, 3),
        destinationIata: (data.destinationIata || guessIata(data.destination || '')).toUpperCase().slice(0, 3),
        summary: data.summary || `${safeDuration}-day trip to ${data.destination}`,
      },
      engine,
    };
  } catch {
    console.info('Agent 1 switched to deterministic request parser.');
    return { parsed: demoParseRequest(input), engine: 'demo' };
  }
}

// AGENT 2: Flight Research Agent (AviationStack + Scheduled Routes RAG)
export async function runFlightResearchAgent(
  request: ParsedTravelRequest,
): Promise<FlightResearchOutput> {
  const [live, flightRag] = await Promise.all([
    fetchLiveFlightsFromAviationStack(
      request.originIata,
      request.destinationIata,
    ),
    retrieveScheduledRoutes({
      query: `scheduled flights from ${request.startingLocation} ${request.originIata} to ${request.destination} ${request.destinationIata}`,
      origin: request.startingLocation,
      destination: request.destination,
      modes: ['Flight'],
      topK: 4,
    }),
  ]);

  if (live.available && live.flights.length > 0) {
    return {
      sourceType: 'verified_live',
      sourceLabel: 'Verified Live Data (AviationStack API)',
      disclaimer:
        'Flight numbers, schedules, and statuses are retrieved live from AviationStack. Seat availability and exact booking fares must be confirmed directly with the airline.',
      flights: live.flights,
      alternativeTransitNote: `Direct or connecting flights between ${request.originIata} and ${request.destinationIata} are shown above. Check airline portals for baggage rules and live ticket pricing.`,
    };
  }

  const ragContextText =
    flightRag.matches.length > 0
      ? flightRag.matches
          .map(
            (m) =>
              `[${m.docId}] (similarity=${m.similarityScore}): ${m.operator} ${m.serviceNumber} | ${m.originCity} (${m.originCode}) -> ${m.destinationCity} (${m.destinationCode}) | Dep ${m.departureTime} (${m.departureHub}) -> Arr ${m.arrivalTime} (${m.arrivalHub}) | ${m.durationLabel} | Days: ${m.operatingDays} | Est Fare: ₹${m.typicalFareInr} | Notes: ${m.notes}`,
          )
          .join('\n')
      : 'No direct RAG flight match found; suggest realistic connecting corridor.';

  const activeEngine = getActiveAiEngine();
  if (activeEngine !== 'demo') {
    try {
      const prompt = `Origin: ${request.startingLocation} (${request.originIata})
Destination: ${request.destination} (${request.destinationIata})
Dates: ${request.departureDate} to ${request.returnDate}
Travellers: ${request.travellers}, Budget: ₹${request.budgetInr}

AviationStack live feed unavailable (${live.error}).

Retrieved Scheduled Flight Documents (${flightRag.retrievalMethod}):
${ragContextText}

Provide 3 realistic flight schedule options grounded in the Retrieved Scheduled Flight Documents above (plus connecting options if needed).
CRITICAL: Set isLiveVerified=false, status="RAG Scheduled Guidance", and preserve matching ragDocId, operatingDays, and ragSimilarity when referencing a retrieved document.
Return JSON:
{
  "flights": [
    {
      "airline": string,
      "flightNumber": string,
      "departureAirport": string,
      "departureIata": string,
      "departureTime": string,
      "arrivalAirport": string,
      "arrivalIata": string,
      "arrivalTime": string,
      "status": "RAG Scheduled Guidance",
      "durationLabel": string,
      "estimatedFareInrPerPerson": number,
      "isLiveVerified": false,
      "ragDocId": string | null,
      "operatingDays": string | null,
      "ragSimilarity": number | null
    }
  ],
  "alternativeTransitNote": string
}`;

      const { data } = await invokeStructuredAgent<{
        flights: FlightResearchOutput['flights'];
        alternativeTransitNote: string;
      }>(AGENT_PROMPTS.flightResearchAgent, prompt);

      const ragById = new Map(flightRag.matches.map((m) => [m.docId, m]));

      return {
        sourceType: 'estimated_guidance',
        sourceLabel: `Scheduled Routes RAG (${flightRag.retrievalMethod})`,
        disclaimer:
          'Flight schedules are retrieved via RAG over our indexed corridor schedules (AviationStack live feed not connected). Seat availability and live fares must be confirmed with the airline.',
        flights: (data.flights || []).map((f) => {
          const matchedDoc = f.ragDocId ? ragById.get(f.ragDocId) : undefined;
          return {
            ...f,
            isLiveVerified: false,
            ragDocId: matchedDoc?.docId || f.ragDocId || undefined,
            operatingDays:
              matchedDoc?.operatingDays || f.operatingDays || 'Daily (verify)',
            ragSimilarity:
              matchedDoc?.similarityScore ?? f.ragSimilarity ?? undefined,
          };
        }),
        alternativeTransitNote:
          data.alternativeTransitNote ||
          'Consider overnight express trains or AC sleeper coaches as a cost-effective alternative if airfares exceed 40% of your total budget.',
      };
    } catch {
      console.info('Agent 2 switched to corridor flight guidance.');
    }
  }

  const ragFlights = flightRag.matches.slice(0, 3).map((m) => ({
    airline: m.operator,
    flightNumber: m.serviceNumber,
    departureAirport: m.departureHub,
    departureIata: m.originCode,
    departureTime: m.departureTime,
    arrivalAirport: m.arrivalHub,
    arrivalIata: m.destinationCode,
    arrivalTime: m.arrivalTime,
    status: 'RAG Scheduled Reference',
    durationLabel: m.durationLabel,
    estimatedFareInrPerPerson: m.typicalFareInr,
    isLiveVerified: false,
    ragDocId: m.docId,
    operatingDays: m.operatingDays,
    ragSimilarity: m.similarityScore,
  }));

  return {
    sourceType: activeEngine === 'demo' ? 'demo' : 'estimated_guidance',
    sourceLabel: `Scheduled Routes RAG (${flightRag.retrievalMethod})`,
    disclaimer:
      'Flight schedules shown are grounded from our Scheduled Routes RAG index. Live seat availability and real-time pricing must be confirmed with the airline.',
    flights:
      ragFlights.length > 0
        ? ragFlights
        : [
            {
              airline: 'IndiGo (Sample Carrier)',
              flightNumber: '6E-Sample',
              departureAirport: `${request.startingLocation} Airport`,
              departureIata: request.originIata,
              departureTime: '08:15 (Est.)',
              arrivalAirport: `${request.destination} Airport`,
              arrivalIata: request.destinationIata,
              arrivalTime: '10:35 (Est.)',
              status: 'Estimated Schedule',
              durationLabel: '2h 20m',
              estimatedFareInrPerPerson: Math.min(
                4800,
                Math.round(request.budgetInr * 0.16),
              ),
              isLiveVerified: false,
            },
          ],
    alternativeTransitNote:
      'For routes under 700 km in India, IRCTC overnight AC trains or intercity sleeper buses can save ₹3,000–₹6,000 per traveller.',
  };
}

// AGENT 2B: Multi-Modal Ground & Water Transport Research Agent (OSRM + Dual Location APIs + Scheduled Routes RAG + Web Grounding)
export async function runGroundTransportAgent(
  request: ParsedTravelRequest,
): Promise<MultiModalTransportOutput> {
  const [originCoords, destinationCoords, snippets, transitRag] =
    await Promise.all([
      resolveOwnLocationCoords(request.startingLocation),
      resolveDestinationCoords(request.destination),
      researchMultiModalTransit(request.startingLocation, request.destination),
      retrieveScheduledRoutes({
        query: `trains buses ferries local shuttle from ${request.startingLocation} to ${request.destination}`,
        origin: request.startingLocation,
        destination: request.destination,
        modes: ['Train', 'Bus', 'Ferry / Boat', 'Metro / Shuttle'],
        topK: 6,
      }),
    ]);

  let roadRoute: RoadRouteInfo | undefined;
  if (originCoords && destinationCoords) {
    roadRoute = await fetchOsrmRoadRoute(originCoords, destinationCoords);
  }

  const ragDocsText =
    transitRag.matches.length > 0
      ? transitRag.matches
          .map(
            (m) =>
              `[${m.docId}] (${m.mode}, similarity=${m.similarityScore}): ${m.operator} | ${m.serviceNumber} | ${m.originCity} -> ${m.destinationCity} | ${m.departureHub} (${m.departureTime}) -> ${m.arrivalHub} (${m.arrivalTime}) | ${m.durationLabel} | Days: ${m.operatingDays} | Est ₹${m.typicalFareInr} | URL: ${m.bookingPortal} | ${m.notes}`,
          )
          .join('\n')
      : 'No exact corridor train/bus match in RAG index.';

  const activeEngine = getActiveAiEngine();
  if (activeEngine !== 'demo') {
    try {
      const roadContext = roadRoute
        ? `VERIFIED ROAD ROUTE (${roadRoute.provider}): ${roadRoute.distanceKm} km, driving time ${roadRoute.durationLabel}.`
        : 'Road route coordinates unavailable; use realistic corridor estimates.';
      const snippetText =
        snippets.length > 0
          ? snippets
              .map((s, i) => `[${i + 1}] ${s.title} (${s.url}): ${s.snippet}`)
              .join('\n')
          : 'Use official Indian Railways (https://www.irctc.co.in), RedBus (https://www.redbus.in), and Google Maps Transit links.';

      const prompt = `Origin: ${request.startingLocation}
Destination: ${request.destination}
Travellers: ${request.travellers}
Travel Style: ${request.travelStyle}
Budget: ₹${request.budgetInr}

${roadContext}

Retrieved Scheduled Routes RAG Documents (${transitRag.retrievalMethod}):
${ragDocsText}

Web Research Snippets:
${snippetText}

Generate 4 to 5 practical non-flight transportation options covering:
- "Train" (prefer matching RAG Train documents, preserving exact ragDocId, serviceNumber, hubs, timings, and operatingDays)
- "Bus" (prefer matching RAG Bus documents, preserving ragDocId & operatingDays)
- "Car / Cab" (using exact verified road distance ${roadRoute?.distanceKm ?? 'estimated'} km and driving duration ${roadRoute?.durationLabel ?? 'estimated'} when road-connected)
- "Ferry / Boat" (ONLY if destination is island/coastal/backwater where ferries are relevant, otherwise omit)
- "Local Transit" (destination mobility: Metro, KTCL Shuttle, Water Metro, Scooter rental)

Return JSON:
{
  "options": [
    {
      "mode": "Train" | "Bus" | "Car / Cab" | "Ferry / Boat" | "Local Transit",
      "operatorOrService": string,
      "routeNameOrNumber": string,
      "departureHub": string,
      "arrivalHub": string,
      "durationLabel": string,
      "distanceKm": number | null,
      "estimatedFareInrPerPerson": number,
      "frequencyOrSchedule": string,
      "bookingOrSourceUrl": string,
      "sourceLabel": string,
      "isLiveVerified": boolean,
      "notes": string,
      "ragDocId": string | null,
      "operatingDays": string | null,
      "ragSimilarity": number | null
    }
  ],
  "localCommuteTips": string[]
}`;

      const { data } = await invokeStructuredAgent<{
        options: MultiModalTransportOutput['options'];
        localCommuteTips: string[];
      }>(AGENT_PROMPTS.groundTransportAgent, prompt);

      const ragById = new Map(transitRag.matches.map((m) => [m.docId, m]));

      const normalizedOptions = (data.options || []).map((opt) => {
        const isOsrmCar = opt.mode === 'Car / Cab' && Boolean(roadRoute?.isLiveVerified);
        const ragMatch = opt.ragDocId ? ragById.get(opt.ragDocId) : undefined;
        return {
          ...opt,
          distanceKm:
            isOsrmCar && roadRoute
              ? roadRoute.distanceKm
              : opt.distanceKm ?? undefined,
          durationLabel:
            isOsrmCar && roadRoute ? roadRoute.durationLabel : opt.durationLabel,
          isLiveVerified: isOsrmCar,
          ragDocId: ragMatch?.docId || opt.ragDocId || undefined,
          operatingDays: ragMatch?.operatingDays || opt.operatingDays || undefined,
          ragSimilarity:
            ragMatch?.similarityScore ?? opt.ragSimilarity ?? undefined,
          sourceLabel: isOsrmCar
            ? 'OSRM Live Routing (Distance & Time)'
            : ragMatch
              ? `Scheduled Routes RAG (${ragMatch.docId})`
              : opt.sourceLabel || 'Research Estimate',
          bookingOrSourceUrl:
            opt.bookingOrSourceUrl && opt.bookingOrSourceUrl.startsWith('http')
              ? opt.bookingOrSourceUrl
              : ragMatch?.bookingPortal ||
                `https://www.google.com/maps/dir/${encodeURIComponent(
                  request.startingLocation,
                )}/${encodeURIComponent(request.destination)}`,
        };
      });

      return {
        originCoords: originCoords ?? undefined,
        destinationCoords: destinationCoords ?? undefined,
        roadRoute,
        sourceType: roadRoute?.isLiveVerified
          ? 'live_routing_and_research'
          : 'research_only',
        sourceLabel: roadRoute?.isLiveVerified
          ? `OSRM Live Routing + Scheduled Routes RAG (${transitRag.retrievalMethod})`
          : `Scheduled Routes RAG (${transitRag.retrievalMethod})`,
        disclaimer:
          'Road distances and drive durations (when marked OSRM Live) are calculated live from OpenStreetMap geometry. Scheduled train, bus, and ferry timetables are retrieved via RAG from our corridor schedule index—confirm live seat availability on IRCTC or operator portals.',
        options: normalizedOptions,
        localCommuteTips:
          data.localCommuteTips && data.localCommuteTips.length > 0
            ? data.localCommuteTips
            : [
                'Use official prepaid taxi counters or app-based cabs from railway stations and bus stands.',
                'For coastal or hill towns, verified two-wheeler rentals often cut local transport costs in half.',
              ],
      };
    } catch {
      console.info('Ground transport switched to RAG deterministic fallback.');
    }
  }

  const dist = roadRoute?.distanceKm ?? 550;
  const dur = roadRoute?.durationLabel ?? '10h 30m';

  const ragFallbackOptions: MultiModalTransportOutput['options'] =
    transitRag.matches.slice(0, 3).map((m) => ({
      mode:
        m.mode === 'Metro / Shuttle'
          ? 'Local Transit'
          : m.mode === 'Flight'
            ? 'Local Transit'
            : m.mode,
      operatorOrService: m.operator,
      routeNameOrNumber: m.serviceNumber,
      departureHub: m.departureHub,
      arrivalHub: m.arrivalHub,
      durationLabel: m.durationLabel,
      distanceKm: dist,
      estimatedFareInrPerPerson: m.typicalFareInr,
      frequencyOrSchedule: `${m.departureTime} → ${m.arrivalTime} · ${m.operatingDays}`,
      bookingOrSourceUrl: m.bookingPortal,
      sourceLabel: `Scheduled Routes RAG (${m.docId})`,
      isLiveVerified: false,
      notes: m.notes,
      ragDocId: m.docId,
      operatingDays: m.operatingDays,
      ragSimilarity: m.similarityScore,
    }));

  const carOption: MultiModalTransportOutput['options'][number] = {
    mode: 'Car / Cab',
    operatorOrService: 'Intercity Highway Drive / Outstation Cab',
    routeNameOrNumber: `${request.startingLocation} to ${request.destination} Road Route`,
    departureHub: request.startingLocation,
    arrivalHub: request.destination,
    durationLabel: dur,
    distanceKm: dist,
    estimatedFareInrPerPerson: Math.max(1200, Math.round((dist * 14) / request.travellers)),
    frequencyOrSchedule: 'On-demand departure',
    bookingOrSourceUrl: `https://www.google.com/maps/dir/${encodeURIComponent(
      request.startingLocation,
    )}/${encodeURIComponent(request.destination)}`,
    sourceLabel: roadRoute?.isLiveVerified
      ? 'OSRM Live Routing'
      : 'Estimated Highway Corridor',
    isLiveVerified: Boolean(roadRoute?.isLiveVerified),
    notes: 'Estimated split per traveller including highway tolls and fuel.',
  };

  return {
    originCoords: originCoords ?? undefined,
    destinationCoords: destinationCoords ?? undefined,
    roadRoute,
    sourceType: roadRoute?.isLiveVerified ? 'live_routing_and_research' : 'demo',
    sourceLabel: roadRoute?.isLiveVerified
      ? `OSRM Live Routing + Scheduled Routes RAG`
      : `Scheduled Routes RAG (${transitRag.retrievalMethod})`,
    disclaimer:
      'Road routing metrics from OSRM are live when marked. Scheduled train, bus, and ferry options are retrieved via RAG from our corridor schedule index—check IRCTC or RedBus for live availability.',
    options: [...ragFallbackOptions, carOption],
    localCommuteTips: [
      `Verify last-mile drop-offs near your stay in ${request.destination} before booking overnight buses.`,
      'Save offline maps and keep UPI ready for local metro, bus, or auto-rickshaw fares.',
    ],
  };
}

// AGENT 3: Hotel Research Agent
export async function runHotelResearchAgent(
  request: ParsedTravelRequest,
): Promise<HotelResearchOutput> {
  const nights = Math.max(1, request.durationDays - 1);
  const research = await researchDestinationHotels(
    request.destination,
    request.travelStyle,
    request.budgetInr,
    request.durationDays,
  );

  const activeEngine = getActiveAiEngine();
  if (activeEngine !== 'demo') {
    try {
      const targetPerNight = Math.max(
        1000,
        Math.round((request.budgetInr * 0.35) / nights),
      );
      const snippetText =
        research.results.length > 0
          ? research.results
              .map((r, i) => `[${i + 1}] ${r.title} (${r.url}): ${r.snippet}`)
              .join('\n')
          : 'No live search snippets returned; rely on established neighborhood knowledge and clearly set sourceUrl to Google Travel Hotels search.';

      const prompt = `Destination: ${request.destination}
Nights: ${nights}
Travellers: ${request.travellers}
Travel Style: ${request.travelStyle}
Total Trip Budget: ₹${request.budgetInr} (target hotel budget approx ₹${targetPerNight}/night)
Preferences: ${request.preferences.join(', ')}

Research Snippets:
${snippetText}

Recommend 4 accommodation options in ${request.destination}.
Return JSON:
{
  "hotels": [
    {
      "name": string,
      "location": string,
      "area": string,
      "description": string,
      "estimatedPricePerNightInr": number | null,
      "totalEstimatedStayInr": number | null,
      "budgetFit": "Within Budget" | "Value Pick" | "Stretch",
      "highlights": string[],
      "sourceUrl": string,
      "sourceTitle": string
    }
  ]
}`;

      const { data } = await invokeStructuredAgent<{
        hotels: HotelResearchOutput['hotels'];
      }>(AGENT_PROMPTS.hotelResearchAgent, prompt);

      const sourceType =
        research.sourceType === 'tavily_research'
          ? 'tavily_research'
          : 'web_research';

      return {
        sourceType,
        sourceLabel:
          sourceType === 'tavily_research'
            ? 'Research-Based Recommendations (Tavily Web Search)'
            : 'Research-Based Recommendations (AI + Web Search Grounding)',
        disclaimer:
          'Hotel descriptions and indicative INR rates are gathered from public research sources. Room availability and final nightly tariffs are unconfirmed until verified directly on the booking portal.',
        hotels: (Array.isArray(data.hotels) ? data.hotels : []).slice(0, 4).map((h) => ({
          ...h,
          name: h.name || `${request.destination} Stay`,
          location: h.location || request.destination,
          area: h.area || 'Central District',
          description: h.description || `Recommended ${request.travelStyle.toLowerCase()} accommodation in ${request.destination}.`,
          highlights: Array.isArray(h.highlights) ? h.highlights : [],
          budgetFit: h.budgetFit || 'Within Budget',
          sourceTitle: h.sourceTitle || 'View Source',
          totalEstimatedStayInr:
            h.totalEstimatedStayInr ??
            (h.estimatedPricePerNightInr ? h.estimatedPricePerNightInr * nights : null),
          sourceUrl:
            h.sourceUrl && h.sourceUrl.startsWith('http')
              ? h.sourceUrl
              : `https://www.google.com/travel/hotels?q=${encodeURIComponent(
                  `${h.name || ''} ${request.destination}`,
                )}`,
        })),
      };
    } catch {
      console.info('Agent 3 using direct grounded hotel results fallback.');
    }
  }

  const perNight = Math.max(1400, Math.round((request.budgetInr * 0.32) / nights));

  if (research.results.length > 0) {
    return {
      sourceType:
        research.sourceType === 'tavily_research'
          ? 'tavily_research'
          : 'web_research',
      sourceLabel:
        research.sourceType === 'tavily_research'
          ? 'Research-Based Recommendations (Tavily Web Search)'
          : 'Research-Based Recommendations (Google Places API)',
      disclaimer:
        'Properties and links are sourced directly from live Google Places / web search results. Indicative INR estimates are budget-scaled—confirm availability and live tariffs directly on the linked portal.',
      hotels: research.results.slice(0, 4).map((item, idx) => ({
        name: item.title,
        location: request.destination,
        area: item.snippet.split('·')[0]?.trim() || request.destination,
        description:
          item.snippet ||
          `${request.travelStyle} stay option in ${request.destination}.`,
        estimatedPricePerNightInr: Math.round(perNight * (1 + idx * 0.1)),
        totalEstimatedStayInr: Math.round(perNight * (1 + idx * 0.1)) * nights,
        budgetFit: idx === 0 ? 'Within Budget' : idx <= 2 ? 'Value Pick' : 'Stretch',
        highlights: [
          `${request.travelStyle} friendly`,
          'Verified Google Maps / Web Link',
          `Approx. ${nights} nights`,
        ],
        sourceUrl: item.url,
        sourceTitle: 'View on Google Maps / Source',
      })),
    };
  }

  return {
    sourceType: 'demo',
    sourceLabel: 'Demo Data · Sample Accommodation Options',
    disclaimer:
      'Demo Mode active: sample stay categories shown for budget planning. Availability and real-time tariffs are not verified.',
    hotels: [
      {
        name: `${request.destination} Coastal Palm Stay (Sample)`,
        location: `Central ${request.destination}`,
        area: 'Prime Sightseeing District',
        description:
          'Clean boutique guesthouse with AC rooms, breakfast option, and quick access to transit hubs.',
        estimatedPricePerNightInr: perNight,
        totalEstimatedStayInr: perNight * nights,
        budgetFit: 'Within Budget',
        highlights: ['Wi-Fi', 'Near local dining', '24h reception'],
        sourceUrl: `https://www.google.com/travel/hotels?q=${encodeURIComponent(request.destination + ' hotels')}`,
        sourceTitle: 'Explore Hotels on Google Travel',
      },
      {
        name: `${request.destination} Heritage Inn (Sample)`,
        location: `${request.destination} Old Quarter`,
        area: 'Cultural Hub',
        description:
          'Mid-range family-friendly property offering spacious rooms and curated local tour desk.',
        estimatedPricePerNightInr: Math.round(perNight * 1.15),
        totalEstimatedStayInr: Math.round(perNight * 1.15) * nights,
        budgetFit: 'Value Pick',
        highlights: ['Breakfast included', 'Airport transfer info', 'Quiet courtyard'],
        sourceUrl: `https://www.google.com/travel/hotels?q=${encodeURIComponent(request.destination + ' heritage stays')}`,
        sourceTitle: 'Explore Heritage Stays',
      },
    ],
  };
}

// AGENT 4: Itinerary Planning Agent
export async function runItineraryPlanningAgent(
  request: ParsedTravelRequest,
  hotels: HotelResearchOutput,
): Promise<ItineraryOutput> {
  const activeEngine = getActiveAiEngine();
  if (activeEngine !== 'demo') {
    try {
      const prompt = `Create a realistic ${request.durationDays}-day itinerary for ${request.destination} starting ${request.departureDate}.
Travellers: ${request.travellers}
Travel Style: ${request.travelStyle}
Preferences: ${request.preferences.join(', ')}
Total Budget: ₹${request.budgetInr}
Suggested Stay Areas: ${hotels.hotels.map((h) => h.area).join(', ')}

Return JSON:
{
  "overview": string (2-3 crisp sentences),
  "bestAreasToStay": string[] (2-3 neighborhoods),
  "days": [
    {
      "dayNumber": number,
      "title": string,
      "dateLabel": string (e.g. "Day 1 · Dec 28"),
      "morning": { "activity": string, "place": string, "duration": string, "travelTip": string, "estimatedCostInr": number },
      "afternoon": { "activity": string, "place": string, "duration": string, "travelTip": string, "estimatedCostInr": number },
      "evening": { "activity": string, "place": string, "duration": string, "travelTip": string, "estimatedCostInr": number },
      "diningPick": { "name": string, "cuisine": string, "approxCostForGroupInr": number },
      "dailyEstimatedCostInr": number
    }
  ],
  "attractions": [
    {
      "name": string,
      "category": string,
      "description": string,
      "bestTime": string,
      "entryFeeInr": number,
      "location": string
    }
  ]
}`;

      const { data } = await invokeStructuredAgent<ItineraryOutput>(
        AGENT_PROMPTS.itineraryPlanningAgent,
        prompt,
      );

      if (Array.isArray(data.days) && data.days.length > 0) {
        const normalizeSlot = (slot: Partial<ItineraryOutput['days'][number]['morning']> | undefined, fallbackLabel: string) => ({
          activity: slot?.activity || `${fallbackLabel} exploration in ${request.destination}`,
          place: slot?.place || request.destination,
          duration: slot?.duration || '2.5 hrs',
          travelTip: slot?.travelTip || 'Confirm opening timings locally.',
          estimatedCostInr: Math.max(0, Math.round(Number(slot?.estimatedCostInr) || 0)),
        });

        return {
          overview: data.overview || `Curated ${request.durationDays}-day itinerary for ${request.destination}.`,
          bestAreasToStay: Array.isArray(data.bestAreasToStay) ? data.bestAreasToStay : [request.destination],
          days: data.days.map((d, idx) => ({
            dayNumber: Number(d.dayNumber) || idx + 1,
            title: d.title || `Day ${idx + 1} in ${request.destination}`,
            dateLabel: d.dateLabel || `Day ${idx + 1} · ${addDays(request.departureDate, idx)}`,
            morning: normalizeSlot(d.morning, 'Morning'),
            afternoon: normalizeSlot(d.afternoon, 'Afternoon'),
            evening: normalizeSlot(d.evening, 'Evening'),
            diningPick: {
              name: d.diningPick?.name || `${request.destination} Local Kitchen`,
              cuisine: d.diningPick?.cuisine || 'Regional Specialties',
              approxCostForGroupInr: Math.max(0, Math.round(Number(d.diningPick?.approxCostForGroupInr) || 800)),
            },
            dailyEstimatedCostInr: Math.max(0, Math.round(Number(d.dailyEstimatedCostInr) || 2000)),
          })),
          attractions: Array.isArray(data.attractions)
            ? data.attractions.map((a) => ({
                name: a.name || `${request.destination} Landmark`,
                category: a.category || 'Sightseeing',
                description: a.description || `Popular stop in ${request.destination}.`,
                bestTime: a.bestTime || 'Morning / Late Afternoon',
                entryFeeInr: Math.max(0, Math.round(Number(a.entryFeeInr) || 0)),
                location: a.location || request.destination,
              }))
            : [],
        };
      }
    } catch {
      console.info('Agent 4 switched to structured fallback itinerary.');
    }
  }

  const days = Array.from({ length: request.durationDays }, (_, idx) => {
    const dayNum = idx + 1;
    const dateStr = addDays(request.departureDate, idx);
    return {
      dayNumber: dayNum,
      title:
        dayNum === 1
          ? `Arrival & Orientation in ${request.destination}`
          : dayNum === request.durationDays
            ? `Local Markets & Departure`
            : `${request.destination} Highlights — Day ${dayNum}`,
      dateLabel: `Day ${dayNum} · ${dateStr}`,
      morning: {
        activity:
          dayNum === 1
            ? `Arrive from ${request.startingLocation}, check in, and take a relaxed neighbourhood walk`
            : `Guided morning exploration of signature landmarks in ${request.destination}`,
        place: `${request.destination} Heritage Zone`,
        duration: '2.5 hrs',
        travelTip: 'Start before 9:00 AM to beat midday crowds and heat.',
        estimatedCostInr: 600 * request.travellers,
      },
      afternoon: {
        activity: `Regional cuisine tasting followed by ${request.preferences[0] || 'cultural sightseeing'}`,
        place: `${request.destination} Central District`,
        duration: '3 hrs',
        travelTip: 'Use local app cabs or rented two-wheelers for short hops.',
        estimatedCostInr: 850 * request.travellers,
      },
      evening: {
        activity: `Sunset promenade walk and vibrant evening street-food market`,
        place: `${request.destination} Waterfront / Bazaar`,
        duration: '2.5 hrs',
        travelTip: 'Carry small cash denominations for local street stalls.',
        estimatedCostInr: 500 * request.travellers,
      },
      diningPick: {
        name: `${request.destination} Kitchen & Spice`,
        cuisine: 'Authentic Regional Specialties',
        approxCostForGroupInr: 750 * request.travellers,
      },
      dailyEstimatedCostInr: 2700 * request.travellers,
    };
  });

  return {
    overview: `A well-paced ${request.durationDays}-day ${request.travelStyle.toLowerCase()} itinerary in ${request.destination} crafted for ${request.travellers} traveller(s), balancing ${request.preferences.join(', ')} within ₹${request.budgetInr.toLocaleString('en-IN')}.`,
    bestAreasToStay: ['Central Sightseeing Quarter', 'Waterfront / Promenade Zone'],
    days,
    attractions: [
      {
        name: `${request.destination} Historic Quarter`,
        category: 'Culture & Heritage',
        description: 'Iconic architectural precinct showcasing regional history and local artisans.',
        bestTime: 'Morning (8:00 AM – 11:00 AM)',
        entryFeeInr: 150,
        location: `Central ${request.destination}`,
      },
      {
        name: `${request.destination} Sunset Point`,
        category: 'Scenic Viewpoint',
        description: 'Popular coastal or hilltop vantage point with panoramic evening views.',
        bestTime: 'Late Afternoon (5:00 PM – 6:45 PM)',
        entryFeeInr: 0,
        location: `West ${request.destination}`,
      },
      {
        name: `${request.destination} Spice & Craft Bazaar`,
        category: 'Food & Shopping',
        description: 'Bustling evening market ideal for regional snacks, souvenirs, and spices.',
        bestTime: 'Evening (6:30 PM – 9:00 PM)',
        entryFeeInr: 0,
        location: `Old Town, ${request.destination}`,
      },
    ],
  };
}

// AGENT 5: Budget and Recommendation Agent
export async function runBudgetAgent(
  request: ParsedTravelRequest,
  flights: FlightResearchOutput,
  hotels: HotelResearchOutput,
  itinerary: ItineraryOutput,
): Promise<BudgetBreakdown> {
  const nights = Math.max(1, request.durationDays - 1);
  const avgFlightPerPerson =
    flights.flights.find((f) => f.estimatedFareInrPerPerson)?.estimatedFareInrPerPerson ??
    Math.round(request.budgetInr * 0.14);
  const estFlightTotal = avgFlightPerPerson * 2 * request.travellers;

  const firstHotelStay =
    hotels.hotels.find((h) => h.totalEstimatedStayInr)?.totalEstimatedStayInr ??
    Math.round(request.budgetInr * 0.3);

  const activeEngine = getActiveAiEngine();
  if (activeEngine !== 'demo') {
    try {
      const prompt = `Calculate a complete INR budget and recommendations for:
Route: ${request.startingLocation} to ${request.destination}
Duration: ${request.durationDays} days (${nights} nights)
Travellers: ${request.travellers}
Target Total Budget: ₹${request.budgetInr}
Travel Style: ${request.travelStyle}
Reference Flight Estimate (round-trip group): ~₹${estFlightTotal}
Reference Hotel Estimate (${nights} nights): ~₹${firstHotelStay}
Itinerary days count: ${itinerary.days.length}

Ensure realistic numbers in INR for Indian travellers.
CRITICAL: estimatedTotalInr MUST equal flights + accommodation + food + transportation + activities.
Return JSON:
{
  "categories": {
    "flights": number,
    "accommodation": number,
    "food": number,
    "transportation": number,
    "activities": number
  },
  "recommendedTargets": {
    "flights": number,
    "accommodation": number,
    "food": number,
    "transportation": number,
    "activities": number
  },
  "costSavingSuggestions": [
    { "title": string, "potentialSavingsInr": number, "detail": string }
  ],
  "personalisedRecommendations": [
    { "category": string, "title": string, "detail": string }
  ],
  "packingChecklist": string[]
}`;

      const { data } = await invokeStructuredAgent<{
        categories: BudgetBreakdown['categories'];
        recommendedTargets: BudgetBreakdown['recommendedTargets'];
        costSavingSuggestions: BudgetBreakdown['costSavingSuggestions'];
        personalisedRecommendations: BudgetBreakdown['personalisedRecommendations'];
        packingChecklist: string[];
      }>(AGENT_PROMPTS.budgetRecommendationAgent, prompt);

      const rawCats: Partial<BudgetBreakdown['categories']> = data.categories || {};
      const cats = {
        flights: Math.max(0, Math.round(Number(rawCats.flights) || 0)),
        accommodation: Math.max(0, Math.round(Number(rawCats.accommodation) || 0)),
        food: Math.max(0, Math.round(Number(rawCats.food) || 0)),
        transportation: Math.max(0, Math.round(Number(rawCats.transportation) || 0)),
        activities: Math.max(0, Math.round(Number(rawCats.activities) || 0)),
      };

      const estimatedTotalInr =
        cats.flights +
        cats.accommodation +
        cats.food +
        cats.transportation +
        cats.activities;
      const safeTravellers = Math.max(1, Number(request.travellers) || 1);

      return {
        currency: 'INR',
        targetBudgetInr: request.budgetInr,
        estimatedTotalInr,
        perPersonInr: Math.round(estimatedTotalInr / safeTravellers),
        withinBudget: estimatedTotalInr <= request.budgetInr,
        varianceInr: request.budgetInr - estimatedTotalInr,
        categories: cats,
        recommendedTargets: {
          flights: Math.max(0, Math.round(Number(data.recommendedTargets?.flights) || request.budgetInr * 0.3)),
          accommodation: Math.max(0, Math.round(Number(data.recommendedTargets?.accommodation) || request.budgetInr * 0.32)),
          food: Math.max(0, Math.round(Number(data.recommendedTargets?.food) || request.budgetInr * 0.16)),
          transportation: Math.max(0, Math.round(Number(data.recommendedTargets?.transportation) || request.budgetInr * 0.12)),
          activities: Math.max(0, Math.round(Number(data.recommendedTargets?.activities) || request.budgetInr * 0.1)),
        },
        costSavingSuggestions: Array.isArray(data.costSavingSuggestions) ? data.costSavingSuggestions : [],
        personalisedRecommendations: Array.isArray(data.personalisedRecommendations)
          ? data.personalisedRecommendations
          : [],
        packingChecklist: Array.isArray(data.packingChecklist) && data.packingChecklist.length > 0
          ? data.packingChecklist
          : [
              'Government Photo ID',
              'Comfortable walking shoes',
              'Sunscreen & reusable bottle',
              'Power bank & UPI payment app',
            ],
      };
    } catch {
      console.info('Agent 5 switched to deterministic budget calculation.');
    }
  }

  const flightsCost = Math.min(estFlightTotal, Math.round(request.budgetInr * 0.32));
  const hotelCost = Math.min(firstHotelStay, Math.round(request.budgetInr * 0.32));
  const foodCost = 700 * request.travellers * request.durationDays;
  const transportCost = 450 * request.durationDays;
  const activitiesCost = 500 * request.travellers * Math.max(1, request.durationDays - 2);
  const estimatedTotalInr =
    flightsCost + hotelCost + foodCost + transportCost + activitiesCost;

  return {
    currency: 'INR',
    targetBudgetInr: request.budgetInr,
    estimatedTotalInr,
    perPersonInr: Math.round(estimatedTotalInr / request.travellers),
    withinBudget: estimatedTotalInr <= request.budgetInr,
    varianceInr: request.budgetInr - estimatedTotalInr,
    categories: {
      flights: flightsCost,
      accommodation: hotelCost,
      food: foodCost,
      transportation: transportCost,
      activities: activitiesCost,
    },
    recommendedTargets: {
      flights: Math.round(request.budgetInr * 0.3),
      accommodation: Math.round(request.budgetInr * 0.32),
      food: Math.round(request.budgetInr * 0.16),
      transportation: Math.round(request.budgetInr * 0.12),
      activities: Math.round(request.budgetInr * 0.1),
    },
    costSavingSuggestions: [
      {
        title: 'Swap one flight leg for overnight express rail',
        potentialSavingsInr: Math.round(flightsCost * 0.35),
        detail: 'Travelling one direction by AC 3-Tier train frees significant budget for experiences and dining.',
      },
      {
        title: 'Choose breakfast-included boutique stays',
        potentialSavingsInr: 400 * request.travellers * nights,
        detail: 'Complimentary breakfast cuts daily café expenses and saves morning transit time.',
      },
      {
        title: 'Rent local two-wheelers or use transit passes',
        potentialSavingsInr: Math.round(transportCost * 0.4),
        detail: 'Avoids point-to-point surge cab fares during peak evening hours.',
      },
    ],
    personalisedRecommendations: [
      {
        category: 'Local Food',
        title: 'Eat where office-goers and locals dine at lunch',
        detail: `Seek out authentic regional thalis and family-run eateries in ${request.destination} rather than tourist-strip restaurants.`,
      },
      {
        category: 'Timing',
        title: 'Cluster attractions by neighborhood',
        detail: 'Follow the Morning–Afternoon–Evening geographic grouping to minimize transit fatigue and cab costs.',
      },
    ],
    packingChecklist: [
      'Original Government ID (Aadhaar / Passport)',
      'Digital & offline copies of transit/stay notes',
      'Breathable cotton clothing & comfortable footwear',
      'Portable power bank & universal adapter',
      'Sunscreen, sunglasses, and personal first-aid kit',
    ],
  };
}
