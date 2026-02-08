import { ProviderResult, SearchResult } from "../types.js";

const DEFAULT_SEARXNG_URL = "http://10.0.0.4:8585/";

interface SearxngResponse {
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
    engine?: string;
  }>;
}

export async function searchSearxng(query: string, maxResults: number = 10): Promise<ProviderResult> {
  const start = Date.now();
  const baseUrl = process.env.SEARXNG_URL || DEFAULT_SEARXNG_URL;
  
  const url = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const searchUrl = new URL("search", url);
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("format", "json");
  searchUrl.searchParams.set("engines", "google,bing,duckduckgo");

  try {
    const response = await fetch(searchUrl.toString());

    if (response.status === 403) {
      return await searchSearxngHtml(query, maxResults, baseUrl);
    }

    if (!response.ok) {
      throw new Error(`SearXNG returned ${response.status}: ${response.statusText}`);
    }

    const data = await response.json() as SearxngResponse;
    const results: SearchResult[] = (data.results || [])
      .slice(0, maxResults)
      .map((item) => ({
        title: item.title || "",
        url: item.url || "",
        snippet: item.content || "",
        source: "searxng",
        metadata: { engine: item.engine }
      }));

    return {
      provider: "web",
      status: "success",
      results,
      duration_ms: Date.now() - start
    };
  } catch (error) {
    return {
      provider: "web",
      status: "error",
      results: [],
      error: error instanceof Error ? error.message : String(error),
      duration_ms: Date.now() - start
    };
  }
}

async function searchSearxngHtml(query: string, maxResults: number, baseUrl: string): Promise<ProviderResult> {
  const start = Date.now();
  
  const url = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const searchUrl = new URL("search", url);
  searchUrl.searchParams.set("q", query);

  try {
    const response = await fetch(searchUrl.toString());
    if (!response.ok) {
      throw new Error(`SearXNG HTML search returned ${response.status}`);
    }

    const html = await response.text();
    const results: SearchResult[] = [];
    
    const articleRegex = /<article[^>]*>([\s\S]*?)<\/article>/g;
    const titleRegex = /<h3[^>]*>([\s\S]*?)<\/h3>/;
    const linkRegex = /href="([^"]*)"/;
    const contentRegex = /<p class="content">([\s\S]*?)<\/p>/;

    let match;
    while ((match = articleRegex.exec(html)) !== null && results.length < maxResults) {
      const articleHtml = match[1];
      
      const titleMatch = titleRegex.exec(articleHtml);
      const linkMatch = linkRegex.exec(articleHtml);
      const contentMatch = contentRegex.exec(articleHtml);

      if (titleMatch && linkMatch) {
        const title = titleMatch[1].replace(/<[^>]+>/g, "").trim();
        const snippet = contentMatch ? contentMatch[1].replace(/<[^>]+>/g, "").trim() : "";
        const url = linkMatch[1];

        results.push({
          title,
          url,
          snippet,
          source: "searxng"
        });
      }
    }

    return {
      provider: "web",
      status: "success",
      results,
      duration_ms: Date.now() - start
    };
  } catch (error) {
    return {
      provider: "web",
      status: "error",
      results: [],
      error: error instanceof Error ? error.message : String(error),
      duration_ms: Date.now() - start
    };
  }
}
