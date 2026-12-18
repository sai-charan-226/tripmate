import { invokeGroundedHotelSearch } from './llmService.ts';

export interface ResearchSnippet {
  title: string;
  url: string;
  snippet: string;
  provider: 'tavily' | 'google_search';
}

export async function researchDestinationHotels(
  destination: string,
  travelStyle: string,
  budgetInr: number,
  durationDays: number,
): Promise<{
  sourceType: 'tavily_research' | 'web_research' | 'none';
  results: ResearchSnippet[];
}> {
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();

  if (tavilyKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          api_key: tavilyKey,
          query: `best ${travelStyle} hotels resorts stays in ${destination} price per night INR`,
          search_depth: 'basic',
          max_results: 6,
        }),
      });
      clearTimeout(timer);

      if (response.ok) {
        const data = (await response.json()) as {
          results?: Array<{ title?: string; url?: string; content?: string }>;
        };
        const snippets: ResearchSnippet[] = (data.results ?? [])
          .filter((r) => r.url && r.title)
          .map((r) => ({
            title: r.title || destination,
            url: r.url || '',
            snippet: (r.content || '').slice(0, 450),
            provider: 'tavily',
          }));

        if (snippets.length > 0) {
          return { sourceType: 'tavily_research', results: snippets };
        }
      }
    } catch {
      console.info('Tavily search unavailable, trying Gemini / Places hotel research.');
    }
  }

  const grounded = await invokeGroundedHotelSearch(
    destination,
    travelStyle,
    budgetInr,
    durationDays,
  );
  if (grounded.length > 0) {
    return {
      sourceType: 'web_research',
      results: grounded.map((g) => ({ ...g, provider: 'google_search' })),
    };
  }

  return { sourceType: 'none', results: [] };
}
