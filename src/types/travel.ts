export type TravelStyle =
  | 'Budget'
  | 'Adventure'
  | 'Relaxation'
  | 'Family'
  | 'Luxury'
  | 'Cultural';

export interface TripInputRequest {
  naturalLanguagePrompt?: string;
  startingLocation?: string;
  destination?: string;
  departureDate?: string;
  returnDate?: string;
  travellers?: number;
  budgetInr?: number;
  preferences?: string[];
  travelStyle?: TravelStyle;
}

export interface ParsedTravelRequest {
  startingLocation: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  durationDays: number;
  travellers: number;
  budgetInr: number;
  preferences: string[];
  travelStyle: TravelStyle;
  needsClarification: boolean;
  clarificationQuestions: string[];
  originIata: string;
  destinationIata: string;
  summary: string;
}

export interface FlightItem {
  airline: string;
  flightNumber: string;
  departureAirport: string;
  departureIata: string;
  departureTime: string;
  arrivalAirport: string;
  arrivalIata: string;
  arrivalTime: string;
  status: string;
  durationLabel: string;
  estimatedFareInrPerPerson?: number;
  isLiveVerified: boolean;
  ragDocId?: string;
  operatingDays?: string;
  ragSimilarity?: number;
}

export interface FlightResearchOutput {
  sourceType: 'verified_live' | 'estimated_guidance' | 'demo';
  sourceLabel: string;
  disclaimer: string;
  flights: FlightItem[];
  alternativeTransitNote: string;
}

export interface HotelItem {
  name: string;
  location: string;
  area: string;
  description: string;
  estimatedPricePerNightInr: number | null;
  totalEstimatedStayInr: number | null;
  budgetFit: 'Within Budget' | 'Value Pick' | 'Stretch';
  highlights: string[];
  sourceUrl: string;
  sourceTitle: string;
}

export interface HotelResearchOutput {
  sourceType: 'tavily_research' | 'web_research' | 'demo';
  sourceLabel: string;
  disclaimer: string;
  hotels: HotelItem[];
}

export interface DaySlot {
  activity: string;
  place: string;
  duration: string;
  travelTip: string;
  estimatedCostInr: number;
}

export interface ItineraryDay {
  dayNumber: number;
  title: string;
  dateLabel: string;
  morning: DaySlot;
  afternoon: DaySlot;
  evening: DaySlot;
  diningPick: {
    name: string;
    cuisine: string;
    approxCostForGroupInr: number;
  };
  dailyEstimatedCostInr: number;
}

export interface AttractionItem {
  name: string;
  category: string;
  description: string;
  bestTime: string;
  entryFeeInr: number;
  location: string;
}

export interface ItineraryOutput {
  overview: string;
  bestAreasToStay: string[];
  days: ItineraryDay[];
  attractions: AttractionItem[];
}

export interface BudgetCategories {
  flights: number;
  accommodation: number;
  food: number;
  transportation: number;
  activities: number;
}

export interface CostSavingSuggestion {
  title: string;
  potentialSavingsInr: number;
  detail: string;
}

export interface PersonalisedRecommendation {
  category: string;
  title: string;
  detail: string;
}

export interface BudgetBreakdown {
  currency: 'INR';
  targetBudgetInr: number;
  estimatedTotalInr: number;
  perPersonInr: number;
  withinBudget: boolean;
  varianceInr: number;
  categories: BudgetCategories;
  recommendedTargets: BudgetCategories;
  costSavingSuggestions: CostSavingSuggestion[];
  personalisedRecommendations: PersonalisedRecommendation[];
  packingChecklist: string[];
}

export type AgentId =
  | 'request_agent'
  | 'flight_agent'
  | 'hotel_agent'
  | 'itinerary_agent'
  | 'budget_agent';

export interface AgentStepStatus {
  id: AgentId;
  stepNumber: number;
  title: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  message: string;
  startedAt?: string;
  completedAt?: string;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  message: string;
  timestamp: string;
}

export type TransportMode =
  | 'Train'
  | 'Bus'
  | 'Car / Cab'
  | 'Ferry / Boat'
  | 'Local Transit';

export interface TransportModeOption {
  mode: TransportMode;
  operatorOrService: string;
  routeNameOrNumber: string;
  departureHub: string;
  arrivalHub: string;
  durationLabel: string;
  distanceKm?: number;
  estimatedFareInrPerPerson: number;
  frequencyOrSchedule: string;
  bookingOrSourceUrl: string;
  sourceLabel: string;
  isLiveVerified: boolean;
  notes: string;
  ragDocId?: string;
  operatingDays?: string;
  ragSimilarity?: number;
}

export interface RoadRouteInfo {
  distanceKm: number;
  durationMinutes: number;
  durationLabel: string;
  provider: 'OSRM Live Routing' | 'Haversine Estimate';
  isLiveVerified: boolean;
}

export interface LocationPoint {
  lat: number;
  lon: number;
  displayName: string;
  provider: string;
}

export interface MultiModalTransportOutput {
  originCoords?: LocationPoint;
  destinationCoords?: LocationPoint;
  roadRoute?: RoadRouteInfo;
  sourceType: 'live_routing_and_research' | 'research_only' | 'demo';
  sourceLabel: string;
  disclaimer: string;
  options: TransportModeOption[];
  localCommuteTips: string[];
}

export type ScheduledRouteMode =
  | 'Flight'
  | 'Train'
  | 'Bus'
  | 'Ferry / Boat'
  | 'Metro / Shuttle';

export interface ScheduledRouteMatch {
  docId: string;
  mode: ScheduledRouteMode;
  originCity: string;
  originCode: string;
  destinationCity: string;
  destinationCode: string;
  operator: string;
  serviceNumber: string;
  departureHub: string;
  arrivalHub: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  operatingDays: string;
  typicalFareInr: number;
  bookingPortal: string;
  notes: string;
  similarityScore: number;
  matchedReason: string;
}

export interface ScheduledRoutesRagResult {
  query: string;
  retrievalMethod: 'gemini-embedding-2+hybrid' | 'lexical-bm25-fallback';
  embeddingModel: string;
  indexedCorpusSize: number;
  answerSummary: string;
  matches: ScheduledRouteMatch[];
  checkedAt: string;
}

export interface TravelPlanRecord {
  threadId: string;
  createdAt: string;
  updatedAt: string;
  saved: boolean;
  aiEngine: 'groq' | 'gemini' | 'demo';
  dataModeLabel: string;
  status: 'running' | 'completed' | 'failed';
  error?: string;
  steps: AgentStepStatus[];
  request: ParsedTravelRequest;
  flights?: FlightResearchOutput;
  groundTransport?: MultiModalTransportOutput;
  scheduledRoutesRag?: ScheduledRoutesRagResult;
  hotels?: HotelResearchOutput;
  itinerary?: ItineraryOutput;
  budget?: BudgetBreakdown;
  conversations: ConversationMessage[];
}

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  storage: string;
  providers: {
    groqConfigured: boolean;
    geminiConfigured: boolean;
    tavilyConfigured: boolean;
    aviationStackConfigured: boolean;
    osrmLiveRouting: boolean;
    ownLocationApi: string;
    destinationLocationApi: string;
    googleMapsConfigured?: boolean;
    googleMapsServices?: string;
    ragScheduledRoutes: string;
    activeAiEngine: 'groq' | 'gemini' | 'demo';
  };
}

