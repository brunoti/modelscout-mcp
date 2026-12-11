import { fetchJson } from "../http.ts"
import { SourceError, type ModelHit, type Source } from "../types.ts"

// Printables public GraphQL API (api.printables.com). The site's own
// www.printables.com/graphql endpoint sits behind Cloudflare; the api.
// subdomain answers anonymous GraphQL GET requests.
// Search field: searchPrints2(query, printType, limit) -> { totalCount, items }.
// Verified live 2026-12-10 for query "benchy" (HTTP 200).
const ENDPOINT = "https://api.printables.com/graphql/"
const MEDIA_BASE = "https://media.printables.com"

const QUERY = `query SearchModels($query: String!, $limit: Int) {
  result: searchPrints2(query: $query, printType: print, limit: $limit) {
    totalCount
    items { id name slug likesCount downloadCount user { handle publicUsername } image { filePath } license { name } }
  }
}`

export const buildPrintablesSearchUrl = (query: string, limit: number): string => {
  const variables = JSON.stringify({ query, limit })
  return `${ENDPOINT}?query=${encodeURIComponent(QUERY)}&variables=${encodeURIComponent(variables)}`
}

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

export const parsePrintablesSearch = (body: unknown): ReadonlyArray<ModelHit> => {
  const root = obj(body)
  if (!root) return []
  const data = obj(root.data) ?? root
  const result = obj(data.result) ?? data
  const items = Array.isArray(result.items) ? result.items : []
  const hits: Array<ModelHit> = []
  for (const item of items) {
    if (!obj(item)) continue
    const id = str(item.id) ?? (typeof item.id === "number" ? String(item.id) : undefined)
    const title = str(item.name) ?? str(item.title)
    if (!id || !title) continue
    const slug = str(item.slug)
    const user = obj(item.user) ? item.user : undefined
    const author = user ? str(user.publicUsername) ?? str(user.handle) : undefined
    const image = obj(item.image) ? item.image : undefined
    const filePath = image ? str(image.filePath) : undefined
    const thumbnailUrl = filePath
      ? (filePath.startsWith("http://") || filePath.startsWith("https://") ? filePath : `${MEDIA_BASE}/${filePath.replace(/^\//, "")}`)
      : undefined
    const license = obj(item.license) ? str(item.license.name) : str(item.license)
    const hit: ModelHit = {
      source: "printables",
      id,
      title,
      url: slug ? `https://www.printables.com/model/${id}-${slug}` : `https://www.printables.com/model/${id}`,
      ...(author ? { author } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(license ? { license } : {}),
      ...(num(item.likesCount) !== undefined ? { likes: item.likesCount as number } : {}),
      ...(num(item.downloadCount) !== undefined ? { downloads: item.downloadCount as number } : {}),
    }
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "printables", name: "Printables", homepage: "https://www.printables.com", access: "public-api" },
  search: async (request, _env) => {
    const body = await fetchJson("printables", buildPrintablesSearchUrl(request.query, request.limit))
    const errors = obj(body)?.errors
    if (Array.isArray(errors) && errors.length > 0) {
      const first = obj(errors[0])
      const message = first ? str(first.message) : undefined
      throw new SourceError({ source: "printables", reason: `GraphQL error: ${message ?? "unknown error"}` })
    }
    return parsePrintablesSearch(body).slice(0, request.limit)
  },
}
