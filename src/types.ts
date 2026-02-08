export type SearchSource = "searxng" | "github" | "grep";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: SearchSource;
  metadata?: Record<string, unknown>;
}

export interface ProviderResult {
  provider: "web" | "github" | "code";
  status: "success" | "error";
  results: SearchResult[];
  error?: string;
  duration_ms: number;
}

export interface SearchOutput {
  query: string;
  timestamp: string;
  providers: Record<string, ProviderResult>;
  cached: boolean;
  file_path: string;
}

export type SearchProviderType = "web" | "github" | "code";
