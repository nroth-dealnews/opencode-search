import { ProviderResult, SearchResult } from "../types.js";
import { execCommand } from "../utils.js";

let isGhAvailable: boolean | null = null;

async function checkGhAvailability(): Promise<boolean> {
  if (isGhAvailable !== null) return isGhAvailable;
  try {
    await execCommand("gh", ["--version"], 2000);
    isGhAvailable = true;
  } catch {
    isGhAvailable = false;
  }
  return isGhAvailable;
}

interface GithubItem {
  number?: number;
  title?: string;
  repository?: { nameWithOwner: string };
  state?: string;
  url: string;
  body?: string;
  fullName?: string;
  description?: string;
  stargazersCount?: number;
  path?: string;
  textMatches?: Array<{ fragment: string }>;
}

export type GithubSearchType = "issues" | "repos" | "code";

export async function searchGithub(
  query: string,
  type: GithubSearchType = "code",
  maxResults: number = 10
): Promise<ProviderResult> {
  const start = Date.now();

  if (!(await checkGhAvailability())) {
    return {
      provider: "github",
      status: "error",
      results: [],
      error: "gh CLI not found",
      duration_ms: Date.now() - start
    };
  }

  try {
    let args: string[] = ["search", type, query, "--limit", maxResults.toString(), "--json"];
    
    if (type === "issues") {
      args.push("number,title,repository,state,url,body");
    } else if (type === "repos") {
      args.push("fullName,description,url,stargazersCount");
    } else {
      args.push("path,repository,url,textMatches");
    }

    const stdout = await execCommand("gh", args);
    const data = JSON.parse(stdout) as GithubItem[];

    const results: SearchResult[] = data.map((item) => {
      let title = "";
      let snippet = "";
      let url = item.url;
      const metadata: Record<string, unknown> = { ...item };

      if (type === "issues") {
        title = `${item.repository?.nameWithOwner}#${item.number}: ${item.title}`;
        snippet = item.body || "";
      } else if (type === "repos") {
        title = item.fullName || "";
        snippet = item.description || "";
      } else {
        title = `${item.repository?.nameWithOwner}/${item.path}`;
        if (item.textMatches && item.textMatches.length > 0) {
          snippet = item.textMatches.map((m) => m.fragment).join(" ... ");
        }
      }

      return {
        title,
        url,
        snippet: snippet.length > 200 ? snippet.substring(0, 200) + "..." : snippet,
        source: "github",
        metadata
      };
    });

    return {
      provider: "github",
      status: "success",
      results,
      duration_ms: Date.now() - start
    };

  } catch (error) {
    return {
      provider: "github",
      status: "error",
      results: [],
      error: error instanceof Error ? error.message : String(error),
      duration_ms: Date.now() - start
    };
  }
}
