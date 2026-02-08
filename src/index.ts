import type { Plugin, ToolContext } from "@opencode-ai/plugin";
import { tool } from "@opencode-ai/plugin";
import { z } from "zod";
import { getCache, setCache } from "./cache.js";
import { searchGithub, GithubSearchType } from "./providers/github.js";
import { searchGrep } from "./providers/grep.js";
import { searchSearxng } from "./providers/searxng.js";
import { ProviderResult, SearchOutput, SearchProviderType } from "./types.js";
import { retry } from "./utils.js";

export const OpenCodeSearchPlugin: Plugin = async () => {
  const searchTool = tool({
    description: "Unified search tool for OpenCode across Web, GitHub, and Code",
    args: {
      query: z.string().describe("Search query"),
      providers: z.array(z.enum(["web", "github", "code"])).min(1).describe("Which search providers to use"),
      github_type: z.enum(["issues", "repos", "code"]).optional().describe("GitHub search type (default: code)"),
      max_results: z.number().min(1).max(50).optional().describe("Max results per provider (default: 10)"),
    },
    async execute(params, ctx: ToolContext) {
      const query = params.query;
      const providers = params.providers as SearchProviderType[];
      const maxResults = params.max_results ?? 10;
      const githubType = (params.github_type ?? "code") as GithubSearchType;

      const cachedResult = await getCache(query);
      if (cachedResult) {
        ctx.metadata({
          title: `Search: ${query}`,
          metadata: {
            providers: Object.keys(cachedResult.providers),
            resultCount: Object.values(cachedResult.providers).reduce((acc, p) => acc + p.results.length, 0),
            cached: true
          }
        });
        return formatOutput(cachedResult);
      }

      const promises = providers.map(async (provider) => {
        switch (provider) {
          case "web":
            return retry(() => searchSearxng(query, maxResults), 2, 1000);
          case "github":
            return retry(() => searchGithub(query, githubType, maxResults), 2, 1000);
          case "code":
            return retry(() => searchGrep(query, maxResults), 2, 1000);
          default:
            throw new Error(`Unknown provider: ${provider}`);
        }
      });

      const settled = await Promise.allSettled(promises);
      const providerResults: Record<string, ProviderResult> = {};

      settled.forEach((result, index) => {
        const providerName = providers[index];
        if (result.status === "fulfilled") {
          providerResults[providerName] = result.value;
        } else {
          providerResults[providerName] = {
            provider: providerName,
            status: "error",
            results: [],
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
            duration_ms: 0
          };
        }
      });

      const output: SearchOutput = {
        query,
        timestamp: new Date().toISOString(),
        providers: providerResults,
        cached: false,
        file_path: ""
      };

      const filePath = await setCache(query, output);
      output.file_path = filePath;

      const totalResults = Object.values(providerResults).reduce((acc, p) => acc + p.results.length, 0);

      ctx.metadata({
        title: `Search: ${query}`,
        metadata: {
          providers: Object.keys(providerResults),
          resultCount: totalResults,
          cached: false
        }
      });

      return formatOutput(output);
    },
  });

  return {
    tool: {
      opencode_search: searchTool,
    },
  };
};

function formatOutput(output: SearchOutput): string {
  const providerList = Object.keys(output.providers);
  const totalResults = Object.values(output.providers).reduce((acc, p) => acc + p.results.length, 0);
  
  let markdown = `# Search Results: ${output.query}\n\n`;
  markdown += `Found ${totalResults} results across ${providerList.length} providers (${providerList.join(", ")}).\n`;
  markdown += `Full results saved to: \`${output.file_path}\`\n\n`;

  for (const [providerName, result] of Object.entries(output.providers)) {
    const icon = providerName === "web" ? "🌍" : providerName === "github" ? "🐙" : "💻";
    markdown += `## ${icon} ${providerName.toUpperCase()}`;
    
    if (result.status === "error") {
      markdown += ` (Error)\n> ${result.error}\n\n`;
      continue;
    }

    markdown += ` (${result.results.length} results, ${result.duration_ms}ms)\n\n`;

    if (result.results.length === 0) {
      markdown += "No results found.\n\n";
    } else {
      result.results.slice(0, 3).forEach((item) => {
        markdown += `- [${item.title}](${item.url})\n`;
        if (item.snippet) {
          const snippet = item.snippet.replace(/\n/g, " ").substring(0, 200);
          markdown += `  > ${snippet}${item.snippet.length > 200 ? "..." : ""}\n`;
        }
        markdown += "\n";
      });
      
      if (result.results.length > 3) {
        markdown += `*...and ${result.results.length - 3} more (see JSON file)*\n\n`;
      }
    }
  }

  return markdown;
}
