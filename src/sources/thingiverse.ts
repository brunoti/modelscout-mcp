import { fetchJson } from "../http.ts"
import { SourceError, type ModelHit, type Source } from "../types.ts"

// Thingiverse API v2: GET https://api.thingiverse.com/search/<q>?type=things&per_page=N
// with header "Authorization: Bearer <THINGIVERSE_TOKEN>".
// No token was available when recording fixtures (live probe 2026-12-10
// returned HTTP 401 {"error":"Unauthorized access...","code":401}), so there
// is no recorded thingiverse-search.json fixture yet. The parser below is
// written against the documented v2 array shape: each thing carries
// id, name, slug, thumbnail, creator {name}, like_count, download_count and
// (on some responses) a direct url; fields are read defensively and
// malformed items are skipped.
const ENDPOINT = "https://api.thingiverse.com/search"

export const buildThingiverseSearchUrl = (query: string, limit: number): string =>
  `${ENDPOINT}/${encodeURIComponent(query)}?type=things&per_page=${limit}`

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

export const parseThingiverseSearch = (body: unknown): ReadonlyArray<ModelHit> => {
  const rootHits = obj(body)?.hits
  const items = Array.isArray(body) ? body : Array.isArray(rootHits) ? rootHits : []
  const hits: Array<ModelHit> = []
  for (const item of items) {
    if (!obj(item)) continue
    const id = str(item.id) ?? (typeof item.id === "number" ? String(item.id) : undefined)
    const title = str(item.name) ?? str(item.title)
    if (!id || !title) continue
    const creator = obj(item.creator) ? item.creator : undefined
    const author = creator ? str(creator.name) : str(item.author)
    const directUrl = str(item.url)
    const url =
      directUrl && directUrl.startsWith("https://")
        ? directUrl
        : `https://www.thingiverse.com/thing:${id}`
    const thumbnailUrl = str(item.thumbnail) ?? str(item.thumbnailUrl)
    const hit: ModelHit = {
      source: "thingiverse",
      id,
      title,
      url,
      ...(author ? { author } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(str(item.license) ? { license: item.license as string } : {}),
      ...(num(item.like_count) !== undefined ? { likes: item.like_count as number } : {}),
      ...(num(item.download_count) !== undefined ? { downloads: item.download_count as number } : {}),
    }
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: {
    id: "thingiverse",
    name: "Thingiverse",
    homepage: "https://www.thingiverse.com",
    access: "public-api",
    requiresToken: "THINGIVERSE_TOKEN",
  },
  search: async (request, env) => {
    const token = env.THINGIVERSE_TOKEN
    if (!token) {
      throw new SourceError({ source: "thingiverse", reason: "not-configured: set THINGIVERSE_TOKEN" })
    }
    const body = await fetchJson("thingiverse", buildThingiverseSearchUrl(request.query, request.limit), {
      headers: { Authorization: `Bearer ${token}` },
    })
    return parseThingiverseSearch(body).slice(0, request.limit)
  },
}
