import { fetchText } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

export const buildCubebrushSearchUrl = (query: string, _limit: number): string =>
  `https://cubebrush.co/marketplace?q=${encodeURIComponent(query)}`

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

export const parseCubebrushSearch = (body: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const chunks = body.split(/<div class="cb-pcard" data-cb-product-id="/)
  for (const chunk of chunks.slice(1)) {
    const id = /^([^"]+)"/.exec(chunk)?.[1] ?? ""
    const href = /href="(\/[^"]+\/products\/[^"]+)"/.exec(chunk)
    const title = clean(/<div class="cb-pcard-title"><a[^>]*>([\s\S]*?)<\/a>/.exec(chunk)?.[1])
    if (id === "" || href === null || title === "") continue
    const url = href[1] !== undefined && href[1].startsWith("//")
      ? `https:${href[1]}`
      : `https://cubebrush.co${href[1] ?? ""}`
    if (!url.startsWith("https://") || seen.has(url)) continue
    seen.add(url)
    const hit: ModelHit = { source: "cubebrush", id, title, url }
    const img = /<img[^>]+src="(https:[^"]+)"/.exec(chunk)
    if (img?.[1] !== undefined) hit.thumbnailUrl = img[1].replace(/&amp;/g, "&")
    const author = clean(/<a class="cb-pcard-store"[^>]*>([\s\S]*?)<\/a>/.exec(chunk)?.[1])
    if (author !== "") hit.author = author
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "cubebrush", name: "Cubebrush", homepage: "https://cubebrush.co", access: "html-scrape" },
  search: async (request, _env) => {
    const body = await fetchText("cubebrush", buildCubebrushSearchUrl(request.query, request.limit))
    return parseCubebrushSearch(body).slice(0, request.limit)
  },
}
