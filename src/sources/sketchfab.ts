import { fetchJson } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

// Sketchfab public v3 search API. Verified live 2026-12-10 for query
// "benchy": HTTP 200 without any token. If SKETCHFAB_TOKEN is set it is
// sent as a Bearer token, but search does not require it.
const ENDPOINT = "https://api.sketchfab.com/v3/search"

export const buildSketchfabSearchUrl = (query: string, limit: number): string =>
  `${ENDPOINT}?type=models&q=${encodeURIComponent(query)}&downloadable=true&count=${limit}`

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

const largestThumbnail = (v: unknown): string | undefined => {
  const thumbnails = obj(v)
  const images = thumbnails && Array.isArray(thumbnails.images) ? thumbnails.images : []
  let best: string | undefined
  let bestWidth = -1
  for (const image of images) {
    const img = obj(image)
    const url = img ? str(img.url) : undefined
    const width = img ? (num(img.width) ?? 0) : 0
    if (url && width > bestWidth) {
      best = url
      bestWidth = width
    }
  }
  return best
}

export const parseSketchfabSearch = (body: unknown): ReadonlyArray<ModelHit> => {
  const root = obj(body)
  const results = root && Array.isArray(root.results) ? root.results : []
  const hits: Array<ModelHit> = []
  for (const item of results) {
    const model = obj(item)
    if (!model) continue
    const id = str(model.uid)
    const title = str(model.name)
    const url = str(model.viewerUrl)
    if (!id || !title || !url || !url.startsWith("https://")) continue
    const user = obj(model.user)
    const author = user ? str(user.displayName) ?? str(user.username) : undefined
    const license = obj(model.license) ? str((model.license as Record<string, unknown>).label) : undefined
    const tagsRaw = Array.isArray(model.tags) ? model.tags : []
    const tags = tagsRaw
      .map((t) => (typeof t === "string" ? t : obj(t) ? str((t as Record<string, unknown>).name) : undefined))
      .filter((t): t is string => typeof t === "string" && t.length > 0)
    const thumbnailUrl = largestThumbnail(model.thumbnails)
    const likes = num(model.likeCount)
    const downloads = num(model.downloadCount)
    hits.push({
      source: "sketchfab",
      id,
      title,
      url,
      ...(author ? { author } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(license ? { license } : {}),
      ...(likes !== undefined ? { likes } : {}),
      ...(downloads !== undefined ? { downloads } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    })
  }
  return hits
}

export const source: Source = {
  info: { id: "sketchfab", name: "Sketchfab", homepage: "https://sketchfab.com", access: "public-api" },
  search: async (request, env) => {
    const token = env.SKETCHFAB_TOKEN
    const body = await fetchJson("sketchfab", buildSketchfabSearchUrl(request.query, request.limit), {
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    })
    return parseSketchfabSearch(body).slice(0, request.limit)
  },
}
