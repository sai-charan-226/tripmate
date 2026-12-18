# TripMate AI — Your Smart AI Travel Companion

An intelligent, multi-agent travel planning web application that converts natural-language travel requests into complete personalized itineraries, flight corridor intelligence, web-grounded hotel recommendations, INR budget analytics, and interactive AI chat refinements.

## Main Features

- **Natural-Language & Structured AI Planner**: Describe trips conversationally (e.g., *"Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000"*) or customize departure, destination, dates, travellers, INR budget, travel style, and preferences.
- **Five-Agent Stateful Workflow**:
  1. **Travel Request Agent** — Extracts origin, destination, IATA airport codes, dates, travellers, INR constraints, and preferences.
  2. **Flight Research Agent** — Queries AviationStack live flights when configured or provides transparent, clearly labeled route guidance without fabricating availability.
  3. **Hotel Research Agent** — Researches accommodations via Tavily or Google Search grounding with source URLs and INR budget fit classification.
  4. **Itinerary Planning Agent** — Generates realistic Morning, Afternoon, and Evening daily schedules, dining picks, and tourist attractions.
  5. **Budget & Recommendation Agent** — Computes itemized INR estimates, compares against target budget, and suggests cost-saving swaps and packing checklists.
- **Real-Time AI Planning Dashboard**: Streams live progress events from the backend via Server-Sent Events (SSE) as each agent runs.
- **Interactive INR Budget Dashboard**: Recharts pie chart, category comparison bar chart, and target-vs-estimated visualization.
- **TripMate AI Chatbot & Saved Trips**: Persistent trip library with full conversation continuation in the context-aware floating assistant.

## Technology Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Recharts, Motion (Framer Motion), Axios, Lucide React
- **Backend**: Node.js, Express, TypeScript (`tsx`), Server-Sent Events (SSE)
- **AI & External APIs**: `@google/genai` (Gemini + Google Search Grounding), Groq LLM API (`llama-3.3-70b-versatile`), Tavily Search API, AviationStack API

## Environment Configuration

Configure `.env` (see `.env.example`):

- `GEMINI_API_KEY` — Gemini API key for server-side multi-agent generation and web grounding
- `GROQ_API_KEY` — (Optional) Groq API key; used automatically when set
- `AVIATIONSTACK_API_KEY` — (Optional) Live flight schedules lookup
- `TAVILY_API_KEY` — (Optional) Tavily web research for accommodations

If external APIs are omitted, TripMate AI transparently labels estimated route guidance or Demo Mode without mixing sample data with verified live API results.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## API Endpoints

- `GET /api/health` — Backend and provider configuration check
- `POST /api/trip/plan` — Start the 5-agent workflow (supports `async: true` for SSE streaming)
- `GET /api/trip/stream/:threadId` — SSE stream of real-time agent checkpoints
- `GET /api/trip/:threadId` — Retrieve a generated travel plan
- `GET /api/trips` — List saved trips
- `POST /api/trip/:threadId/save` — Toggle saved state
- `DELETE /api/trip/:threadId` — Delete a saved trip and its thread history
- `POST /api/chat` — Conversational AI travel assistant and trip continuation

## Troubleshooting

- **Missing live flight data**: Ensure `AVIATIONSTACK_API_KEY` is valid and check that the origin/destination have commercial IATA codes; otherwise, TripMate AI displays clearly labeled Estimated Route Guidance.
- **Rate limits or invalid keys**: Verify your API keys in environment variables / Secrets and restart the server.
