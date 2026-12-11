import { describe, expect, test } from "bun:test"
import { findSource, sources } from "../src/sources/index.ts"

describe("sources registry", () => {
  test("given the sources registry: should contain at least 10 sources with unique ids matching ^[a-z0-9-]+$ and https homepages", () => {
    expect(sources.length).toBeGreaterThanOrEqual(10)
    const ids = sources.map((source) => source.info.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const source of sources) {
      expect(source.info.id).toMatch(/^[a-z0-9-]+$/)
      expect(source.info.homepage.startsWith("https://")).toBe(true)
    }
  })

  test("given the sources registry: should resolve findSource by id and miss unknown ids", () => {
    const first = sources[0]
    expect(first).toBeDefined()
    if (first !== undefined) {
      expect(findSource(first.info.id)).toBe(first)
    }
    expect(findSource("no-such-source")).toBeUndefined()
  })
})
