import { fetchText } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

export const build3dexportSearchUrl = (query: string, _limit: number): string =>
  `https://3dexport.com/search?search_keywords=${encodeURIComponent(query)}`

const decodeEntities = (text: string): string =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")

const clean = (text: string | undefined): string =>
  text === undefined ? "" : decodeEntities(text.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()

export const parse3dexportSearch = (body: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const chunks = body.split(/<div class="dribomos"/)
  for (const chunk of chunks.slice(1)) {
    const idMatch = /data-id="(\d+)"/.exec(chunk)
    const nameMatch = /data-name="([^"]*)"/.exec(chunk)
    const hrefMatch = /href="(https:\/\/3dexport\.com\/3d-model-[^"]+)"/.exec(chunk)
    const title = clean(nameMatch?.[1])
    const url = hrefMatch?.[1] ?? ""
    const id = idMatch?.[1] ?? ""
    if (id === "" || title === "" || !url.startsWith("https://") || seen.has(url)) continue
    seen.add(url)
    const img = /<img[^>]+src="([^"]+)"/.exec(chunk)
    const author = clean(/data-brand="([^"]*)"/.exec(chunk)?.[1])
    const hit: ModelHit = { source: "3dexport", id, title, url }
    const thumbnail = img?.[1] !== undefined ? decodeEntities(img[1]) : ""
    if (thumbnail.startsWith("https://")) hit.thumbnailUrl = thumbnail
    if (author !== "") hit.author = author
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "3dexport", name: "3DExport", homepage: "https://3dexport.com", access: "html-scrape" },
  search: async (request, _env) => {
    const body = await fetchText("3dexport", build3dexportSearchUrl(request.query, request.limit))
    return parse3dexportSearch(body).slice(0, request.limit)
  },
}
