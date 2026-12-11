import { fetchJson } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

// Creality Cloud public search API (the admin.crealitycloud.com apiBase the
// site's Nuxt config publishes). Verified live 2026-12-10 for query "benchy":
// it must be called with POST + JSON body; a GET returns code 405. The search
// page itself is a JS shell with no server-rendered results.
const ENDPOINT = "https://admin.crealitycloud.com/api/cxy/smart_search/v1/model"

export const buildCrealityCloudSearchUrl = (query: string, limit: number): string =>
  `${ENDPOINT}?keyword=${encodeURIComponent(query)}&page=1&pageSize=${limit}`

const obj = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)

export const parseCrealityCloudSearch = (body: unknown): ReadonlyArray<ModelHit> => {
  const root = obj(body)
  const result = root ? obj(root.result) : undefined
  const list = result && Array.isArray(result.list) ? result.list : []
  const hits: Array<ModelHit> = []
  for (const item of list) {
    const model = obj(item)
    if (!model) continue
    const id = str(model.id)
    const title = str(model.groupName)
    const alias = str(model.urlAlias) ?? id
    if (!id || !title || !alias) continue
    const url = `https://www.crealitycloud.com/model-detail/${alias}`
    const user = obj(model.userInfo)
    const author = user ? str(user.nickName) : undefined
    const covers = Array.isArray(model.covers) ? model.covers : []
    const cover = covers.length > 0 ? obj(covers[0]) : undefined
    const thumbnailUrl = cover ? str(cover.url) : undefined
    const license = str(model.license)
    const likes = num(model.likeCount)
    const downloads = num(model.downloadCount)
    hits.push({
      source: "creality-cloud",
      id,
      title,
      url,
      ...(author ? { author } : {}),
      ...(thumbnailUrl && thumbnailUrl.startsWith("https://") ? { thumbnailUrl } : {}),
      ...(license ? { license } : {}),
      ...(likes !== undefined ? { likes } : {}),
      ...(downloads !== undefined ? { downloads } : {}),
    })
  }
  return hits
}

export const source: Source = {
  info: { id: "creality-cloud", name: "Creality Cloud", homepage: "https://www.crealitycloud.com", access: "public-api" },
  search: async (request, _env) => {
    const body = await fetchJson("creality-cloud", buildCrealityCloudSearchUrl(request.query, request.limit), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        page: 1,
        pageSize: request.limit,
        keyword: request.query,
        mallAdVersion: 1,
        trendType: 1,
        multiMark: 0,
        promoType: 0,
        isVip: 0,
      }),
    })
    return parseCrealityCloudSearch(body).slice(0, request.limit)
  },
}
