import { fetchJson } from "../http.ts"
import type { ModelHit, Source } from "../types.ts"

export const source: Source = {
  info: {
    id: "myminifactory",
    name: "MyMiniFactory",
    homepage: "https://www.myminifactory.com",
    access: "html-scrape",
  },
  search: async (request, _env) => {
    const body = await fetchJson(source.info.id, buildMyMiniFactorySearchUrl(request.query, request.limit))
    return parseMyMiniFactorySearch(body).slice(0, request.limit)
  },
}

// The public /search page is a client-side shell with no server-rendered results;
// the SearchPage component calls this same-site JSON endpoint instead.
export const buildMyMiniFactorySearchUrl = (query: string, limit: number): string => {
  const perPage = Math.max(1, Math.min(limit, 50))
  return `https://www.myminifactory.com/api/search?object=1&bundle=1&query=${encodeURIComponent(query)}&page=1&per_page=${perPage}`
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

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

// JSON path: the /api/search response ({ objectResults: [...] }).
// HTML path: fall back to /object/ anchors when handed the search page markup.
export const parseMyMiniFactorySearch = (body: unknown | string): ReadonlyArray<ModelHit> => {
  let parsed: unknown = body
  if (typeof body === "string") {
    try {
      parsed = JSON.parse(body) as unknown
    } catch {
      return parseHtml(body)
    }
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.objectResults)) return []
  const hits: ModelHit[] = []
  for (const item of parsed.objectResults) {
    if (!isRecord(item)) continue
    const id = typeof item.id === "string" || typeof item.id === "number" ? String(item.id) : ""
    const title = typeof item.name === "string" ? item.name.trim() : ""
    const rawUrl =
      typeof item.absolute_url === "string" && item.absolute_url !== ""
        ? item.absolute_url
        : typeof item.url === "string" && item.url !== ""
          ? `https://www.myminifactory.com/object/${item.url.replace(/^\/+/, "")}`
          : ""
    if (id === "" || title === "" || !rawUrl.startsWith("https://")) continue
    const hit: ModelHit = {
      source: source.info.id,
      id,
      title,
      url: rawUrl,
      ...(typeof item.user_name === "string" && item.user_name !== "" ? { author: item.user_name } : {}),
      ...(typeof item.obj_img === "string" && item.obj_img.startsWith("https://") ? { thumbnailUrl: item.obj_img } : {}),
      ...(typeof item.likes === "number" ? { likes: item.likes } : {}),
    }
    hits.push(hit)
  }
  return hits
}

const parseHtml = (html: string): ReadonlyArray<ModelHit> => {
  const hits: ModelHit[] = []
  const seen = new Set<string>()
  const anchorPattern = /<a\b[^>]*href="([^"]*\/object\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g
  for (const match of html.matchAll(anchorPattern)) {
    const href = match[1] ?? ""
    const title = decodeEntities((match[2] ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()
    let url: string
    try {
      url = new URL(href, source.info.homepage).href
    } catch {
      continue
    }
    if (!url.startsWith("https://") || title === "" || seen.has(url)) continue
    const id = url.split("/").filter(Boolean).pop() ?? ""
    if (id === "") continue
    seen.add(url)
    hits.push({ source: source.info.id, id, title, url })
  }
  return hits
}
