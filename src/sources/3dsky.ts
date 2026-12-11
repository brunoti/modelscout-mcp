import { fetchText } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

// 3DSky catalog search. The search parameter is `query` (see the site's
// SearchAction schema and Angular models service): /3dmodels?query=benchy
// returns server-rendered model cards. The generic `?q=` parameter is ignored.
export const build3dskySearchUrl = (query: string, _limit: number): string =>
  `https://3dsky.org/3dmodels?query=${encodeURIComponent(query)}`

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

export const parse3dskySearch = (body: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const chunks = body.split(/<app-model-card /)
  for (const chunk of chunks.slice(1)) {
    const href = /href="\/3dmodels\/show\/([^"]+)"/.exec(chunk)
    const titleAttr = /class="model-title"><a[^>]*title="([^"]+)"/.exec(chunk)?.[1]
    const titleText = /class="model-title"><a[^>]*>([\s\S]*?)<\/a>/.exec(chunk)?.[1]
    const title = clean(titleAttr ?? titleText)
    if (href === null || title === "") continue
    const slug = href[1] ?? ""
    const url = `https://3dsky.org/3dmodels/show/${slug}`
    if (slug === "" || seen.has(url)) continue
    seen.add(url)
    const hit: ModelHit = { source: "3dsky", id: slug, title, url }
    const img = /<img[^>]+src="(https:[^"]+)"/.exec(chunk)
    if (img?.[1] !== undefined) hit.thumbnailUrl = img[1].replace(/&amp;/g, "&")
    hits.push(hit)
  }
  return hits
}

export const source: Source = {
  info: { id: "3dsky", name: "3DSky", homepage: "https://3dsky.org", access: "html-scrape" },
  search: async (request, _env) => {
    const body = await fetchText("3dsky", build3dskySearchUrl(request.query, request.limit))
    return parse3dskySearch(body).slice(0, request.limit)
  },
}
