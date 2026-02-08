import { ProviderResult, SearchResult } from "../types.js";

interface GrepHit {
  _source?: {
    repo?: { raw?: string } | string;
    path?: { raw?: string } | string;
    content?: string;
    branch?: string;
  };
}

interface GrepResponse {
  hits?: {
    hits?: GrepHit[];
  };
}

const GREP_API_URL = "https://grep.app/api/search";
const GREP_MCP_URL = "https://mcp.grep.app";

export async function searchGrep(query: string, maxResults: number = 10, isRegex: boolean = false): Promise<ProviderResult> {
  const start = Date.now();
  
  try {
    const url = new URL(GREP_API_URL);
    url.searchParams.set("q", query);
    url.searchParams.set("page", "1");
    url.searchParams.set("per_page", maxResults.toString());
    if (isRegex) {
      url.searchParams.set("regexp", "true");
    }

    const response = await fetch(url.toString());
    
    if (!response.ok) {
      return await searchGrepMcp(query, maxResults, isRegex, start);
    }

    const data = await response.json() as GrepResponse;
    const hits = data.hits?.hits || [];

    const results: SearchResult[] = hits.map((hit) => {
      const source = hit._source || {};
      const repo = (typeof source.repo === 'object' ? source.repo?.raw : source.repo) || "unknown";
      const path = (typeof source.path === 'object' ? source.path?.raw : source.path) || "";
      const content = source.content || "";
      
      return {
        title: `${repo}/${path}`,
        url: `https://github.com/${repo}/blob/${source.branch || "master"}/${path}`,
        snippet: content.length > 200 ? content.substring(0, 200) + "..." : content,
        source: "grep",
        metadata: { repo, path, branch: source.branch }
      };
    });

    return {
      provider: "code",
      status: "success",
      results,
      duration_ms: Date.now() - start
    };

  } catch (error) {
    return await searchGrepMcp(query, maxResults, isRegex, start);
  }
}

async function searchGrepMcp(query: string, maxResults: number, isRegex: boolean, startTime: number): Promise<ProviderResult> {
  try {
    const url = new URL("/search", GREP_MCP_URL);
    url.searchParams.set("q", query);
    if (isRegex) url.searchParams.set("regexp", "true");
    
    const response = await fetch(url.toString());
    if (!response.ok) {
      throw new Error(`Grep MCP returned ${response.status}`);
    }

    const data = await response.json() as unknown;
    
    const results: SearchResult[] = [];
    if (Array.isArray(data)) {
       data.slice(0, maxResults).forEach((item: any) => {
         results.push({
           title: item.title || item.name || "Unknown",
           url: item.url || "",
           snippet: item.snippet || item.content || item.description || "",
           source: "grep"
         });
       });
    } else if (data && typeof data === 'object' && 'results' in data && Array.isArray((data as any).results)) {
       (data as any).results.slice(0, maxResults).forEach((item: any) => {
         results.push({
           title: item.title || item.name || "Unknown",
           url: item.url || "",
           snippet: item.snippet || item.content || item.description || "",
           source: "grep"
         });
       });
    }

    return {
      provider: "code",
      status: "success",
      results,
      duration_ms: Date.now() - startTime
    };

  } catch (error) {
    return {
      provider: "code",
      status: "error",
      results: [],
      error: error instanceof Error ? error.message : String(error),
      duration_ms: Date.now() - startTime
    };
  }
}
