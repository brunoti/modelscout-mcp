import { fetchText } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

export const buildPinshapeSearchUrl = (query: string, _limit: number): string =>
  `https://pinshape.com/items?search=${encodeURIComponent(query)}`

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

const absoluteHttps = (raw: string): string => {
  if (raw.startsWith("//")) return `https:${raw}`
  if (raw.startsWith("/")) return `https://pinshape.com${raw}`
  return raw
}

export const parsePinshapeSearch = (body: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const chunks = body.split(/<div class="card card-item/)
  for (const chunk of chunks.slice(1)) {
    const href = /href="(\/items\/([0-9]+-[^"]+))"/.exec(chunk)
    const titleMatch = /<h5 class="card-title[^"]*">([\s\S]*?)<\/h5>/.exec(chunk)
    const title = clean(titleMatch?.[1])
    if (href === null || title === "") continue
    const slug = href[2] ?? ""
    const url = absoluteHttps(href[1] ?? "")
    if (!url.startsWith("https://") || slug === "" || seen.has(url)) continue
    seen.add(url)
    const img = /<img[^>]+src="([^"]+)"/.exec(chunk)
    const likes = /<span class="likes-count">(\d+)<\/span>/.exec(chunk)
    const downloads = /bi-download"><\/i>\s*(\d+)/.exec(chunk)
    const author = /designer-link[\s\S]*?<img[^>]+(?:alt|title)="([^"]+)"/.exec(chunk)
    const hit: ModelHit = { source: "pinshape", id: slug, title, url }
    const thumbnail = img?.[1] !== undefined ? absoluteHttps(img[1]).replace(/&amp;/g, "&") : ""
    if (thumbnail.startsWith("https://")) hit.thumbnailUrl = thumbnail
    if (author?.[1] !== undefined && clean(author[1]) !== "") hit.author = clean(author[1])
    if (likes?.[1] !== undefined) hit.likes = Number(likes[1])
    if (downloads?.[1] !== undefined) hit.downloads = Number(downloads[1])
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "pinshape", name: "Pinshape", homepage: "https://pinshape.com", access: "html-scrape" },
  search: async (request, _env) => {
    const body = await fetchText("pinshape", buildPinshapeSearchUrl(request.query, request.limit))
    return parsePinshapeSearch(body).slice(0, request.limit)
  },
}
