import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  appendConversationMessage,
  deleteTripByThreadId,
  getTripByThreadId,
  listSavedTrips,
  markTripSaved,
} from './server/db/store.ts';
import {
  createWorkflowThread,
  executeTravelGraph,
  workflowEmitter,
} from './server/graph/travelWorkflow.ts';
import { AGENT_PROMPTS } from './server/prompts/agentPrompts.ts';
import { getActiveAiEngine, invokeChatbot } from './server/services/llmService.ts';
import {
  detectOwnLocation,
  searchDestinationLocations,
  searchOwnLocations,
} from './server/services/locationService.ts';
import { SCHEDULED_ROUTES_CORPUS } from './server/rag/scheduledRoutesCorpus.ts';
import { checkScheduledRoutesWithRag } from './server/rag/scheduledRoutesRag.ts';
import type { ScheduledRouteMode, TripInputRequest } from './src/types/travel.ts';

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    storage: 'local-checkpoint-store',
    providers: {
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
      tavilyConfigured: Boolean(process.env.TAVILY_API_KEY?.trim()),
      aviationStackConfigured: Boolean(process.env.AVIATIONSTACK_API_KEY?.trim()),
      osrmLiveRouting: true,
      ownLocationApi: 'Google Maps Geocoding & Places + Open-Meteo',
      destinationLocationApi: 'Photon (Komoot) Location API',
      googleMapsConfigured: Boolean(
        [process.env.VITE_GOOGLE_MAPS_API_KEY, process.env.GOOGLE_MAPS_API_KEY].some(
          (k) => {
            const trimmed = (k || '').trim();
            return Boolean(trimmed && trimmed !== 'MY_GOOGLE_MAPS_API_KEY');
          },
        ),
      ),
      googleMapsServices: 'Maps JS API, Places API (New), Routes API, Geocoding & Geolocation APIs',
      ragScheduledRoutes:
        process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
          ? `gemini-embedding-2 Vector RAG (${SCHEDULED_ROUTES_CORPUS.length} routes)`
          : `BM25 Corridor Index (${SCHEDULED_ROUTES_CORPUS.length} routes)`,
      activeAiEngine: getActiveAiEngine(),
    },
  });
});

// Own Location API (Search via Open-Meteo Geocoding)
app.get('/api/location/own-search', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const results = await searchOwnLocations(q);
    res.json({ provider: 'Open-Meteo Geocoding API', results });
  } catch (err) {
    console.error('Error in GET /api/location/own-search:', err);
    res.status(500).json({ error: 'Unable to search starting locations right now.' });
  }
});

// Own Location Auto-Detect (Nominatim / Photon Reverse Geocode from GPS / Client-IP Geolocation fallback)
app.get('/api/location/detect-own', async (req, res) => {
  try {
    const rawLat = req.query.lat !== undefined ? String(req.query.lat).trim() : '';
    const rawLon = req.query.lon !== undefined ? String(req.query.lon).trim() : '';
    const parsedLat = rawLat !== '' ? Number(rawLat) : undefined;
    const parsedLon = rawLon !== '' ? Number(rawLon) : undefined;
    const lat =
      parsedLat !== undefined && Number.isFinite(parsedLat) ? parsedLat : undefined;
    const lon =
      parsedLon !== undefined && Number.isFinite(parsedLon) ? parsedLon : undefined;

    const forwarded = req.headers['x-forwarded-for'];
    const rawForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const clientIp =
      rawForwarded?.split(',')[0]?.trim() || req.socket.remoteAddress || undefined;

    const detected = await detectOwnLocation(lat, lon, clientIp);
    if (!detected) {
      res.status(404).json({ error: 'Unable to determine your current city automatically.' });
      return;
    }
    res.json(detected);
  } catch (err) {
    console.error('Error in GET /api/location/detect-own:', err);
    res.status(500).json({ error: 'Unable to detect your location right now.' });
  }
});

// Destination Location API (Search via Photon Komoot + Nominatim fallback)
app.get('/api/location/destination-search', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const results = await searchDestinationLocations(q);
    res.json({ provider: 'Photon (Komoot) Location API', results });
  } catch (err) {
    console.error('Error in GET /api/location/destination-search:', err);
    res.status(500).json({ error: 'Unable to search destinations right now.' });
  }
});

// RAG Scheduled Routes Checker (Vector embeddings + hybrid corridor search + grounded summary)
app.post('/api/routes/rag-check', async (req, res) => {
  try {
    const body = (req.body || {}) as {
      query?: string;
      origin?: string;
      destination?: string;
      modes?: ScheduledRouteMode[];
      topK?: number;
    };

    const queryText =
      body.query?.trim() ||
      [
        body.origin ? `from ${body.origin.trim()}` : '',
        body.destination ? `to ${body.destination.trim()}` : '',
        'scheduled flights trains buses ferries',
      ]
        .filter(Boolean)
        .join(' ');

    if (!queryText) {
      res.status(400).json({
        error: 'Provide a query, origin, or destination to check scheduled routes.',
      });
      return;
    }

    const result = await checkScheduledRoutesWithRag({
      query: queryText,
      origin: body.origin?.trim(),
      destination: body.destination?.trim(),
      modes: Array.isArray(body.modes) && body.modes.length > 0 ? body.modes : undefined,
      topK: body.topK ?? 6,
    });

    res.json(result);
  } catch (err) {
    console.error('Error in POST /api/routes/rag-check:', err);
    res.status(500).json({
      error: 'Unable to run scheduled routes RAG lookup right now.',
    });
  }
});

// Start multi-agent travel planning workflow
app.post('/api/trip/plan', async (req, res) => {
  try {
    const body = (req.body || {}) as TripInputRequest & { async?: boolean };
    const hasNatural = Boolean(body.naturalLanguagePrompt?.trim());
    const hasStructured = Boolean(body.destination?.trim());

    if (!hasNatural && !hasStructured) {
      res.status(400).json({
        error: 'Please provide either a destination or a natural-language travel request.',
      });
      return;
    }

    if (body.budgetInr !== undefined && body.budgetInr !== null && String(body.budgetInr).trim() !== '') {
      const parsedBudget = Number(body.budgetInr);
      if (!Number.isFinite(parsedBudget) || parsedBudget < 1000) {
        res.status(400).json({
          error: 'Budget must be at least ₹1,000 INR.',
        });
        return;
      }
      body.budgetInr = parsedBudget;
    }

    const record = createWorkflowThread(body);

    if (body.async) {
      // Run workflow asynchronously and stream progress over SSE
      void executeTravelGraph(record.threadId, body).catch((err) => {
        console.error(`Async workflow error for ${record.threadId}:`, err);
      });
      res.status(202).json({
        threadId: record.threadId,
        status: record.status,
        record,
      });
      return;
    }

    const completed = await executeTravelGraph(record.threadId, body);
    res.json({
      threadId: completed.threadId,
      status: completed.status,
      record: completed,
    });
  } catch (err) {
    console.error('Error in POST /api/trip/plan:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to generate travel plan right now.',
    });
  }
});

// Server-Sent Events stream for real-time 5-agent progress
app.get('/api/trip/stream/:threadId', (req, res) => {
  const { threadId } = req.params;
  const existing = getTripByThreadId(threadId);
  if (!existing) {
    res.status(404).json({ error: 'Trip thread not found' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: unknown) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent(
    existing.status === 'failed'
      ? {
          type: 'error',
          error: existing.error || 'Workflow execution failed.',
          record: existing,
        }
      : {
          type: existing.status === 'completed' ? 'done' : 'checkpoint',
          record: existing,
        },
  );

  if (existing.status === 'completed' || existing.status === 'failed') {
    res.end();
    return;
  }

  const listener = (payload: { type: string }) => {
    sendEvent(payload);
    if (payload.type === 'done' || payload.type === 'error') {
      res.end();
    }
  };

  workflowEmitter.on(`progress:${threadId}`, listener);

  req.on('close', () => {
    workflowEmitter.off(`progress:${threadId}`, listener);
  });
});

// Retrieve trip plan by threadId
app.get('/api/trip/:threadId', (req, res) => {
  const record = getTripByThreadId(req.params.threadId);
  if (!record) {
    res.status(404).json({ error: 'Travel plan not found' });
    return;
  }
  res.json(record);
});

// Save or unsave trip
app.post('/api/trip/:threadId/save', (req, res) => {
  const saved = req.body?.saved !== undefined ? Boolean(req.body.saved) : true;
  const updated = markTripSaved(req.params.threadId, saved);
  if (!updated) {
    res.status(404).json({ error: 'Travel plan not found' });
    return;
  }
  res.json(updated);
});

// List saved trips
app.get('/api/trips', (_req, res) => {
  res.json({ trips: listSavedTrips() });
});

// Delete a saved trip
app.delete('/api/trip/:threadId', (req, res) => {
  const deleted = deleteTripByThreadId(req.params.threadId);
  if (!deleted) {
    res.status(404).json({ error: 'Travel plan not found' });
    return;
  }
  res.json({ deleted: true, threadId: req.params.threadId });
});

// Conversational travel companion chatbot & thread continuation
app.post('/api/chat', async (req, res) => {
  try {
    const { threadId, message, history } = req.body as {
      threadId?: string;
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; message: string }>;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const trip = threadId ? getTripByThreadId(threadId) : null;
    let tripContext: string | undefined;

    if (trip) {
      appendConversationMessage(trip.threadId, 'user', message.trim());
      tripContext = JSON.stringify({
        route: `${trip.request.startingLocation} -> ${trip.request.destination}`,
        dates: `${trip.request.departureDate} to ${trip.request.returnDate}`,
        travellers: trip.request.travellers,
        targetBudgetInr: trip.request.budgetInr,
        estimatedTotalInr: trip.budget?.estimatedTotalInr,
        budgetBreakdown: trip.budget?.categories,
        roadRoute: trip.groundTransport?.roadRoute,
        groundTransportOptions: trip.groundTransport?.options.map((o) => ({
          mode: o.mode,
          operator: o.operatorOrService,
          route: o.routeNameOrNumber,
          duration: o.durationLabel,
          estFareInr: o.estimatedFareInrPerPerson,
          ragDocId: o.ragDocId,
          operatingDays: o.operatingDays,
        })),
        scheduledRoutesRag: trip.scheduledRoutesRag?.matches.map((m) => ({
          docId: m.docId,
          mode: m.mode,
          service: `${m.operator} ${m.serviceNumber}`,
          schedule: `${m.departureTime} -> ${m.arrivalTime} (${m.operatingDays})`,
          estFareInr: m.typicalFareInr,
        })),
        hotels: trip.hotels?.hotels.map((h) => ({
          name: h.name,
          area: h.area,
          estNightlyInr: h.estimatedPricePerNightInr,
        })),
        itineraryDays: trip.itinerary?.days.map((d) => ({
          day: d.dayNumber,
          title: d.title,
          morning: d.morning.activity,
          afternoon: d.afternoon.activity,
          evening: d.evening.activity,
        })),
      });
    }

    const activeHistory = trip
      ? trip.conversations.slice(0, -1).map((c) => ({
          role: c.role,
          message: c.message,
        }))
      : history || [];

    const result = await invokeChatbot(
      AGENT_PROMPTS.travelChatbotAssistant,
      activeHistory,
      message.trim(),
      tripContext,
    );

    if (trip) {
      appendConversationMessage(trip.threadId, 'assistant', result.reply);
    }

    res.json({
      reply: result.reply,
      engine: result.engine,
      threadId: trip?.threadId ?? null,
      conversations: trip?.conversations ?? null,
    });
  } catch (err) {
    console.error('Error in POST /api/chat:', err);
    res.status(500).json({
      error: 'Unable to process chat message right now.',
    });
  }
});

// Unknown /api/* routes return JSON 404 instead of SPA HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Express error middleware (e.g. malformed JSON request bodies)
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      err instanceof SyntaxError
        ? 'Invalid JSON request payload.'
        : err instanceof Error
          ? err.message
          : 'Internal server error.';
    res.status(status).json({ error: message });
  },
);

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
