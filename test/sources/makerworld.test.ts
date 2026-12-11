import { describe, expect, test } from "bun:test"
import fixture from "../../src/fixtures/makerworld-search.json" with { type: "json" }
import { buildMakerworldSearchUrl, parseMakerworldSearch, source } from "../../src/sources/makerworld.ts"
import { SourceError } from "../../src/types.ts"

describe("makerworld", () => {
  test("given the recorded fixture: should parse at least one valid hit", () => {
    const hits = parseMakerworldSearch(fixture)
    expect(hits.length).toBeGreaterThanOrEqual(1)
    for (const hit of hits) {
      expect(hit.source).toBe(source.info.id)
      expect(hit.id.length).toBeGreaterThan(0)
      expect(hit.title.length).toBeGreaterThan(0)
      expect(hit.url.startsWith("https://")).toBe(true)
    }
  })

  test("given a query with spaces and &: should encode it in the build URL", () => {
    const url = buildMakerworldSearchUrl("benchy & boat", 5)
    expect(url.includes(" ")).toBe(false)
    expect(url.includes("benchy & boat")).toBe(false)
    expect(url).toContain(`keyword=${encodeURIComponent("benchy & boat")}`)
  })

  test("given fetch returning HTTP 500: should reject with SourceError", async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response("server error", { status: 500 })) as unknown as typeof fetch
    try {
      await expect(source.search({ query: "benchy", limit: 5 }, {})).rejects.toBeInstanceOf(SourceError)
    } finally {
      globalThis.fetch = original
    }
  })
})
