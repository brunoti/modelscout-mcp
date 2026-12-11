import { fetchText } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

export const buildPolyPizzaSearchUrl = (query: string, _limit: number): string =>
  `https://poly.pizza/search/${encodeURIComponent(query)}`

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

export const parsePolyPizzaSearch = (body: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const chunks = body.split(/<div class="MuiPaper-root MuiCard-root/)
  for (const chunk of chunks.slice(1)) {
    const first = /href="\/m\/([^"/]+)"/.exec(chunk)
    if (first?.[1] === undefined) continue
    const id = first[1]
    const url = `https://poly.pizza/m/${id}`
    if (seen.has(url)) continue
    const titleMatch = new RegExp(`href="/m/${id.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}">([\\s\\S]*?)</a>`)
    const title = clean(titleMatch.exec(chunk)?.[1]) || clean(/MuiCardMedia-root" title="([^"]*)"/.exec(chunk)?.[1])
    if (title === "") continue
    seen.add(url)
    const img = /<img src="(https:\/\/static\.poly\.pizza\/[^"]+)"/.exec(chunk)
    const author = /href="\/u\/[^"]*">([\s\S]*?)<\/a>/.exec(chunk)
    const hit: ModelHit = { source: "poly-pizza", id, title, url }
    if (img?.[1] !== undefined) hit.thumbnailUrl = img[1].replace(/&amp;/g, "&")
    if (author?.[1] !== undefined && clean(author[1]) !== "") hit.author = clean(author[1])
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "poly-pizza", name: "Poly Pizza", homepage: "https://poly.pizza", access: "html-scrape" },
  search: async (request, _env) => {
    const body = await fetchText("poly-pizza", buildPolyPizzaSearchUrl(request.query, request.limit))
    return parsePolyPizzaSearch(body).slice(0, request.limit)
  },
}
