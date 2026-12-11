import { describe, expect, test } from "bun:test"
import { buildCrealityCloudSearchUrl, parseCrealityCloudSearch, source } from "../../src/sources/creality-cloud.ts"
import { SourceError } from "../../src/types.ts"

const fixturePath = new URL("../../src/fixtures/creality-cloud-search.json", import.meta.url).pathname
const fixture = JSON.parse(await Bun.file(fixturePath).text()) as unknown

describe("creality-cloud source", () => {
  test("given the recorded fixture: should parse at least one valid hit", () => {
    const hits = parseCrealityCloudSearch(fixture)
    expect(hits.length).toBeGreaterThanOrEqual(1)
    for (const hit of hits) {
      expect(hit.source).toBe(source.info.id)
      expect(hit.id.length).toBeGreaterThan(0)
      expect(hit.title.length).toBeGreaterThan(0)
      expect(hit.url.startsWith("https://")).toBe(true)
    }
  })

  test("given a query with spaces and &: should encode the build URL", () => {
    const url = buildCrealityCloudSearchUrl("benchy & boat", 5)
    expect(url).not.toContain(" ")
    expect(url).not.toContain("benchy & boat")
    expect(url).toContain(encodeURIComponent("benchy & boat"))
  })

  test("given fetch returning HTTP 500: should reject with SourceError", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => new Response("oops", { status: 500 })) as unknown as typeof fetch
    try {
      await expect(source.search({ query: "benchy", limit: 5 }, {})).rejects.toBeInstanceOf(SourceError)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
