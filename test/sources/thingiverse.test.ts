import { describe, expect, test } from "bun:test"
import { buildThingiverseSearchUrl, parseThingiverseSearch, source } from "../../src/sources/thingiverse.ts"
import { SourceError } from "../../src/types.ts"

// No live fixture could be recorded without a THINGIVERSE_TOKEN (the API
// answers HTTP 401). When src/fixtures/thingiverse-search.json exists it is
// parsed here; until then this test is skipped rather than fed invented data.
const fixtureUrl = new URL("../../src/fixtures/thingiverse-search.json", import.meta.url)
const hasFixture = await Bun.file(fixtureUrl).exists()

describe("thingiverse", () => {
  test.skipIf(!hasFixture)(
    "given the recorded fixture: should parse at least one valid hit",
    async () => {
      const fixture: unknown = await Bun.file(fixtureUrl).json()
      const hits = parseThingiverseSearch(fixture)
      expect(hits.length).toBeGreaterThanOrEqual(1)
      for (const hit of hits) {
        expect(hit.source).toBe(source.info.id)
        expect(hit.id.length).toBeGreaterThan(0)
        expect(hit.title.length).toBeGreaterThan(0)
        expect(hit.url.startsWith("https://")).toBe(true)
      }
    },
  )

  test("given a query with spaces and &: should encode it in the build URL", () => {
    const url = buildThingiverseSearchUrl("benchy & boat", 5)
    expect(url.includes(" ")).toBe(false)
    expect(url.includes("benchy & boat")).toBe(false)
    expect(url).toContain(`/${encodeURIComponent("benchy & boat")}?`)
  })

  test("given fetch returning HTTP 500: should reject with SourceError", async () => {
    const original = globalThis.fetch
    globalThis.fetch = (async () => new Response("server error", { status: 500 })) as unknown as typeof fetch
    try {
      await expect(
        source.search({ query: "benchy", limit: 5 }, { THINGIVERSE_TOKEN: "test-token" }),
      ).rejects.toBeInstanceOf(SourceError)
    } finally {
      globalThis.fetch = original
    }
  })

  test("given no THINGIVERSE_TOKEN: should reject with a not-configured SourceError", async () => {
    await expect(source.search({ query: "benchy", limit: 5 }, {})).rejects.toMatchObject({
      source: "thingiverse",
      reason: "not-configured: set THINGIVERSE_TOKEN",
    })
  })
})
