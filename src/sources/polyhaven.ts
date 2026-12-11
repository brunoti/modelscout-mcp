import { fetchJson } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

// Poly Haven public API. Verified live 2026-12-10: GET /assets?t=models
// returns HTTP 200, an object keyed by asset slug (522 models). There is
// no server-side text search, so filtering happens client-side over the
// slug, name, tags and categories. Query "benchy" matches nothing there
// (closest hits contain "bench"); query "bench" matches bench_vice_01,
// painted_wooden_bench and assets tagged "bench".
const ENDPOINT = "https://api.polyhaven.com/assets?t=models"

export const buildPolyhavenSearchUrl = (_query: string, _limit: number): string => ENDPOINT

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim().length > 0 ? v : undefined)
const strArray = (v: unknown): Array<string> =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : []

export const parsePolyhavenSearch = (body: unknown, query?: string): ReadonlyArray<ModelHit> => {
  const root = obj(body)
  if (!root) return []
  // A query was supplied but matches nothing: return [] rather than all assets.
  if (query !== undefined && query.trim().length === 0) return []
  const tokens = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : []
  const hits: Array<ModelHit> = []
  for (const [slug, value] of Object.entries(root)) {
    const asset = obj(value)
    if (!asset || slug.length === 0) continue
    const title = str(asset.name)
    if (!title) continue
    const tags = strArray(asset.tags)
    const categories = strArray(asset.categories)
    if (tokens.length > 0) {
      const haystack = `${slug} ${title} ${tags.join(" ")} ${categories.join(" ")}`.toLowerCase()
      if (!tokens.every((token) => haystack.includes(token))) continue
    }
    const authors = obj(asset.authors)
    const author = authors ? Object.keys(authors)[0] : undefined
    const thumbnailUrl = str(asset.thumbnail_url)
    const downloads =
      typeof asset.download_count === "number" && Number.isFinite(asset.download_count)
        ? asset.download_count
        : undefined
    hits.push({
      source: "polyhaven",
      id: slug,
      title,
      url: `https://polyhaven.com/a/${slug}`,
      ...(author ? { author } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(downloads !== undefined ? { downloads } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    })
  }
  return hits
}

export const source: Source = {
  info: { id: "polyhaven", name: "Poly Haven", homepage: "https://polyhaven.com", access: "public-api" },
  search: async (request, _env) => {
    const body = await fetchJson("polyhaven", buildPolyhavenSearchUrl(request.query, request.limit))
    return parsePolyhavenSearch(body, request.query).slice(0, request.limit)
  },
}
