import { describe, expect, test } from "bun:test"
import fixture from "../../src/fixtures/polyhaven-search.json" with { type: "json" }
import { buildPolyhavenSearchUrl, parsePolyhavenSearch, source } from "../../src/sources/polyhaven.ts"
import { SourceError } from "../../src/types.ts"

describe("polyhaven", () => {
  test('given the recorded fixture (query "bench"; "benchy" matches nothing on Poly Haven): should parse at least one valid hit', () => {
    const hits = parsePolyhavenSearch(fixture, "bench")
    expect(hits.length).toBeGreaterThanOrEqual(1)
    for (const hit of hits) {
      expect(hit.source).toBe(source.info.id)
      expect(hit.id.length).toBeGreaterThan(0)
      expect(hit.title.length).toBeGreaterThan(0)
      expect(hit.url.startsWith("https://")).toBe(true)
    }
  })

  test("given a query with spaces and &: should encode it in the build URL", () => {
    const url = buildPolyhavenSearchUrl("benchy & boat", 5)
    expect(url.includes(" ")).toBe(false)
    expect(url.includes("benchy &")).toBe(false)
  })

  test("given fetch returning HTTP 500: should reject with SourceError", async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response("server error", { status: 500 })) as unknown as typeof fetch
    try {
      await expect(source.search({ query: "bench", limit: 5 }, {})).rejects.toBeInstanceOf(SourceError)
    } finally {
      globalThis.fetch = original
    }
  })

  test('given a query that matches nothing ("benchy"): should return no hits, not all assets', () => {
    expect(parsePolyhavenSearch(fixture, "benchy")).toEqual([])
  })
})
