import { EventEmitter } from 'events';
import {
  runBudgetAgent,
  runFlightResearchAgent,
  runGroundTransportAgent,
  runHotelResearchAgent,
  runItineraryPlanningAgent,
  runTravelRequestAgent,
} from '../agents/fiveAgents.ts';
import { getTripByThreadId, saveCheckpoint } from '../db/store.ts';
import { checkScheduledRoutesWithRag } from '../rag/scheduledRoutesRag.ts';
import { getActiveAiEngine } from '../services/llmService.ts';
import type {
  AgentId,
  AgentStepStatus,
  TravelPlanRecord,
  TripInputRequest,
} from '../../src/types/travel.ts';

export const workflowEmitter = new EventEmitter();
workflowEmitter.setMaxListeners(100);

function createInitialSteps(): AgentStepStatus[] {
  return [
    {
      id: 'request_agent',
      stepNumber: 1,
      title: 'Understanding Travel Request',
      status: 'pending',
      message: 'Waiting to parse destination, dates, travellers, and INR budget.',
    },
    {
      id: 'flight_agent',
      stepNumber: 2,
      title: 'Searching Flights & Ground Transport',
      status: 'pending',
      message: 'Waiting to query AviationStack, OSRM road routing, and train/bus transit.',
    },
    {
      id: 'hotel_agent',
      stepNumber: 3,
      title: 'Researching Hotels',
      status: 'pending',
      message: 'Waiting to gather web-grounded accommodation options.',
    },
    {
      id: 'itinerary_agent',
      stepNumber: 4,
      title: 'Creating Itinerary',
      status: 'pending',
      message: 'Waiting to assemble day-by-day Morning, Afternoon & Evening plan.',
    },
    {
      id: 'budget_agent',
      stepNumber: 5,
      title: 'Calculating Budget',
      status: 'pending',
      message: 'Waiting to compute INR expense distribution and savings tips.',
    },
  ];
}

function updateStep(
  record: TravelPlanRecord,
  agentId: AgentId,
  patch: Partial<AgentStepStatus>,
) {
  record.steps = record.steps.map((step) =>
    step.id === agentId ? { ...step, ...patch } : step,
  );
  saveCheckpoint(record);
  workflowEmitter.emit(`progress:${record.threadId}`, {
    type: 'checkpoint',
    record,
  });
}

export function createWorkflowThread(input: TripInputRequest): TravelPlanRecord {
  const threadId = `trip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const activeEngine = getActiveAiEngine();

  const initial: TravelPlanRecord = {
    threadId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    saved: true,
    aiEngine: activeEngine,
    dataModeLabel:
      activeEngine === 'groq'
        ? 'Groq Llama 3.3 + Live Research'
        : activeEngine === 'gemini'
          ? 'Gemini AI + Live OSRM & Web Grounding'
          : 'Demo Mode + Live OSRM Routing',
    status: 'running',
    steps: createInitialSteps(),
    request: {
      startingLocation: input.startingLocation || 'Detecting...',
      destination: input.destination || 'Detecting...',
      departureDate: input.departureDate || '',
      returnDate: input.returnDate || '',
      durationDays: 5,
      travellers: input.travellers || 2,
      budgetInr: input.budgetInr || 25000,
      preferences: input.preferences || [],
      travelStyle: input.travelStyle || 'Relaxation',
      needsClarification: false,
      clarificationQuestions: [],
      originIata: 'DEL',
      destinationIata: 'GOI',
      summary: input.naturalLanguagePrompt || 'Processing travel request...',
    },
    conversations: [
      {
        id: `msg_${Date.now()}`,
        role: 'user',
        message:
          input.naturalLanguagePrompt ||
          `Plan a ${input.travelStyle || 'custom'} trip from ${input.startingLocation} to ${input.destination} for ${input.travellers || 2} travellers with budget ₹${input.budgetInr || 25000}.`,
        timestamp: new Date().toISOString(),
      },
    ],
  };

  saveCheckpoint(initial);
  return initial;
}

export async function executeTravelGraph(
  threadId: string,
  input: TripInputRequest,
): Promise<TravelPlanRecord> {
  const record = getTripByThreadId(threadId);
  if (!record) {
    throw new Error(`Thread ${threadId} not found`);
  }

  try {
    // Node 1: Travel Request Agent
    updateStep(record, 'request_agent', {
      status: 'running',
      startedAt: new Date().toISOString(),
      message: 'Extracting origin, destination, dates, travellers, and INR constraints...',
    });
    const reqResult = await runTravelRequestAgent(input);
    record.request = reqResult.parsed;
    record.aiEngine = reqResult.engine;
    record.dataModeLabel =
      reqResult.engine === 'groq'
        ? 'Groq AI Multi-Agent Engine'
        : reqResult.engine === 'gemini'
          ? 'Gemini AI + Live OSRM Engine'
          : 'Demo Mode + Live OSRM Routing';
    updateStep(record, 'request_agent', {
      status: 'completed',
      completedAt: new Date().toISOString(),
      message: `Parsed ${reqResult.parsed.durationDays}-day trip: ${reqResult.parsed.startingLocation} (${reqResult.parsed.originIata}) → ${reqResult.parsed.destination} (${reqResult.parsed.destinationIata}).`,
    });

    // Node 2: Flight, Multi-Modal Ground Transport & Scheduled Routes RAG
    updateStep(record, 'flight_agent', {
      status: 'running',
      startedAt: new Date().toISOString(),
      message: `Querying Scheduled Routes RAG, AviationStack flights, and OSRM road distance (${record.request.startingLocation} → ${record.request.destination})...`,
    });
    const [flights, groundTransport, scheduledRoutesRag] = await Promise.all([
      runFlightResearchAgent(record.request),
      runGroundTransportAgent(record.request),
      checkScheduledRoutesWithRag({
        query: `scheduled flights, trains, buses, ferries and shuttles from ${record.request.startingLocation} to ${record.request.destination}`,
        origin: record.request.startingLocation,
        destination: record.request.destination,
        topK: 6,
      }),
    ]);
    record.flights = flights;
    record.groundTransport = groundTransport;
    record.scheduledRoutesRag = scheduledRoutesRag;
    updateStep(record, 'flight_agent', {
      status: 'completed',
      completedAt: new Date().toISOString(),
      message: `Retrieved ${scheduledRoutesRag.matches.length} RAG schedule docs · ${flights.flights.length} flights & ${groundTransport.options.length} ground options${
        groundTransport.roadRoute
          ? ` (${groundTransport.roadRoute.distanceKm} km by road)`
          : ''
      }.`,
    });

    // Node 3: Hotel Research Agent
    updateStep(record, 'hotel_agent', {
      status: 'running',
      startedAt: new Date().toISOString(),
      message: `Researching ${record.request.travelStyle.toLowerCase()} stays in ${record.request.destination}...`,
    });
    const hotels = await runHotelResearchAgent(record.request);
    record.hotels = hotels;
    updateStep(record, 'hotel_agent', {
      status: 'completed',
      completedAt: new Date().toISOString(),
      message: `Found ${hotels.hotels.length} stay recommendations with source links.`,
    });

    // Node 4: Itinerary Planning Agent
    updateStep(record, 'itinerary_agent', {
      status: 'running',
      startedAt: new Date().toISOString(),
      message: `Scheduling ${record.request.durationDays} days of Morning, Afternoon & Evening activities...`,
    });
    const itinerary = await runItineraryPlanningAgent(record.request, hotels);
    record.itinerary = itinerary;
    updateStep(record, 'itinerary_agent', {
      status: 'completed',
      completedAt: new Date().toISOString(),
      message: `Created ${itinerary.days.length}-day itinerary and ${itinerary.attractions.length} attractions.`,
    });

    // Node 5: Budget and Recommendation Agent
    updateStep(record, 'budget_agent', {
      status: 'running',
      startedAt: new Date().toISOString(),
      message: 'Computing INR cost breakdown, variance, and cost-saving tips...',
    });
    const budget = await runBudgetAgent(
      record.request,
      flights,
      hotels,
      itinerary,
    );
    record.budget = budget;
    record.status = 'completed';
    record.conversations.push({
      id: `msg_${Date.now()}`,
      role: 'assistant',
      message: `Your ${record.request.durationDays}-day trip plan from ${record.request.startingLocation} to ${record.request.destination} is ready! Total estimated cost is ₹${budget.estimatedTotalInr.toLocaleString('en-IN')} (${budget.withinBudget ? 'within' : 'slightly above'} your ₹${budget.targetBudgetInr.toLocaleString('en-IN')} target). Ask me anything to refine days, hotels, or costs.`,
      timestamp: new Date().toISOString(),
    });
    updateStep(record, 'budget_agent', {
      status: 'completed',
      completedAt: new Date().toISOString(),
      message: `Estimated total ₹${budget.estimatedTotalInr.toLocaleString('en-IN')} (${budget.withinBudget ? 'Within budget' : 'Over target budget'}).`,
    });

    workflowEmitter.emit(`progress:${threadId}`, {
      type: 'done',
      record,
    });
    return record;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Workflow execution failed';
    record.status = 'failed';
    record.error = message;
    saveCheckpoint(record);
    workflowEmitter.emit(`progress:${threadId}`, {
      type: 'error',
      error: message,
      record,
    });
    throw err;
  }
}
