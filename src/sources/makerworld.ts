import { fetchJson } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

// MakerWorld (Bambu Lab) has no official public API; the website itself uses
// GET /api/v1/search-service/select/design2?keyword=...&limit=...
// (also served from api.bambulab.com). Verified live 2026-12-10: the bare
// makerworld.com host answers this JSON endpoint with HTTP 200 while its
// HTML pages sit behind Cloudflare. Response: { hits: [...], total, ... }.
const ENDPOINT = "https://makerworld.com/api/v1/search-service/select/design2"

export const buildMakerworldSearchUrl = (query: string, limit: number): string =>
  `${ENDPOINT}?keyword=${encodeURIComponent(query)}&limit=${limit}`

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

export const parseMakerworldSearch = (body: unknown): ReadonlyArray<ModelHit> => {
  const root = obj(body)
  if (!root || !Array.isArray(root.hits)) return []
  const hits: Array<ModelHit> = []
  for (const item of root.hits) {
    if (!obj(item)) continue
    const id = str(item.id) ?? (typeof item.id === "number" ? String(item.id) : undefined)
    const title = str(item.title) ?? str(item.name)
    if (!id || !title) continue
    const slug = str(item.slug)
    const creator = obj(item.designCreator) ? item.designCreator : obj(item.creator) ? item.creator : undefined
    const author = creator ? str(creator.name) : str(item.author)
    const thumbnailUrl = str(item.cover) ?? str(item.coverPortrait) ?? str(item.thumbnail)
    const tags = Array.isArray(item.tags) ? item.tags.filter((t: unknown): t is string => typeof t === "string") : []
    const hit: ModelHit = {
      source: "makerworld",
      id,
      title,
      url: slug ? `https://makerworld.com/en/models/${id}-${slug}` : `https://makerworld.com/en/models/${id}`,
      ...(author ? { author } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(str(item.license) ? { license: item.license as string } : {}),
      ...(num(item.likeCount) !== undefined ? { likes: item.likeCount as number } : {}),
      ...(num(item.downloadCount) !== undefined ? { downloads: item.downloadCount as number } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    }
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "makerworld", name: "MakerWorld", homepage: "https://makerworld.com", access: "public-api" },
  search: async (request, _env) => {
    const body = await fetchJson("makerworld", buildMakerworldSearchUrl(request.query, request.limit))
    return parseMakerworldSearch(body).slice(0, request.limit)
  },
}
