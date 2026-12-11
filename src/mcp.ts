import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { Effect } from "effect"
import { z } from "zod"
import { searchModels } from "./search.ts"
import { sources } from "./sources/index.ts"

const listSourceInfos = () =>
  sources.map((source) => {
    const tokenVar = source.info.requiresToken
    const configured =
      tokenVar !== undefined && process.env[tokenVar] !== undefined && process.env[tokenVar] !== ""
    const base = {
      id: source.info.id,
      name: source.info.name,
      homepage: source.info.homepage,
      access: source.info.access,
      tokenConfigured: configured,
    }
    return tokenVar === undefined ? base : { ...base, requiresToken: tokenVar }
  })

export const createServer = (): McpServer => {
  const server = new McpServer({ name: "modelscout-mcp", version: "0.1.0" })

  server.registerTool(
    "search_models",
    {
      description:
        `Search ${sources.length} public 3D-model sites in one call (see list_sources for the list). Returns merged, deduplicated model hits plus a per-source status report with found and shown counts.`,
      inputSchema: {
        query: z.string().min(1).max(200).describe("Search query, e.g. 'benchy'"),
        sources: z
          .array(z.string())
          .optional()
          .describe("Source ids to search (see list_sources); omit to search all"),
        limit: z.number().int().min(1).max(50).optional().describe("Maximum total hits (default 10)"),
      },
    },
    async ({ query, sources: requestedSources, limit }) => {
      const input = {
        query,
        ...(requestedSources === undefined ? {} : { sources: requestedSources }),
        ...(limit === undefined ? {} : { limit }),
      }
      const result = await Effect.runPromise(
        Effect.result(searchModels(input, { sources, env: process.env })),
      )
      if (result._tag === "Failure") {
        return {
          isError: true,
          content: [{ type: "text" as const, text: result.failure.reason }],
        }
      }
      const value = result.success
      return {
        content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
        structuredContent: value as unknown as Record<string, unknown>,
      }
    },
  )

  server.registerTool(
    "list_sources",
    {
      description:
        `List the ${sources.length} 3D-model sources searched by search_models, including which require an env-var token and whether that token is currently configured.`,
    },
    async () => {
      const infos = listSourceInfos()
      return {
        content: [{ type: "text" as const, text: JSON.stringify(infos, null, 2) }],
        structuredContent: { sources: infos } as unknown as Record<string, unknown>,
      }
    },
  )

  return server
}
