import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { InvalidQuery, InvalidSource, searchModels } from "../src/search.ts"
import type { SearchModelsDeps, SearchModelsInput } from "../src/search.ts"
import { SourceError } from "../src/types.ts"
import type { ModelHit, Source } from "../src/types.ts"

const hit = (source: string, id: string, url: string): ModelHit => ({
  source,
  id,
  title: `Model ${id}`,
  url,
})

interface FakeOpts {
  readonly requiresToken?: string
  readonly failWith?: unknown
  readonly onSearch?: (limit: number) => void
}

const fakeSource = (id: string, hits: ReadonlyArray<ModelHit>, opts: FakeOpts = {}): Source => ({
  info: {
    id,
    name: id,
    homepage: `https://${id}.example.com`,
    access: "public-api",
    ...(opts.requiresToken === undefined ? {} : { requiresToken: opts.requiresToken }),
  },
  search: async (request) => {
    opts.onSearch?.(request.limit)
    if (opts.failWith !== undefined) throw opts.failWith
    return hits
  },
})

const run = (input: SearchModelsInput, deps: SearchModelsDeps) =>
  Effect.runPromise(Effect.result(searchModels(input, deps)))

describe("searchModels", () => {
  test("given two sources with a shared url: should dedupe", async () => {
    const alpha = fakeSource("alpha", [
      hit("alpha", "1", "https://example.com/1"),
      hit("alpha", "2", "https://example.com/shared"),
    ])
    const beta = fakeSource("beta", [
      hit("beta", "1", "https://example.com/shared"),
      hit("beta", "2", "https://example.com/2"),
    ])
    const result = await run({ query: "benchy" }, { sources: [alpha, beta], env: {} })
    expect(result._tag).toBe("Success")
    if (result._tag !== "Success") return
    const urls = result.success.hits.map((h) => h.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.filter((url) => url === "https://example.com/shared")).toHaveLength(1)
    expect(result.success.hits).toHaveLength(3)
  })

  test("given one source rejecting with SourceError: should report status error and still return the other source's hits", async () => {
    const bad = fakeSource("bad", [], {
      failWith: new SourceError({ source: "bad", reason: "HTTP 500 from bad.example.com" }),
    })
    const good = fakeSource("good", [hit("good", "1", "https://good.example.com/1")])
    const result = await run({ query: "benchy" }, { sources: [bad, good], env: {} })
    expect(result._tag).toBe("Success")
    if (result._tag !== "Success") return
    expect(result.success.hits.map((h) => h.url)).toEqual(["https://good.example.com/1"])
    const badResult = result.success.sources.find((s) => s.id === "bad")
    const goodResult = result.success.sources.find((s) => s.id === "good")
    expect(badResult?.status).toBe("error")
    expect(badResult?.reason).toContain("HTTP 500")
    expect(badResult?.count).toBe(0)
    expect(goodResult?.status).toBe("ok")
    expect(goodResult?.count).toBe(1)
  })

  test("given requiresToken set and env missing: should report not-configured and not call search", async () => {
    let called = false
    const tokened = fakeSource("tokened", [hit("tokened", "1", "https://tokened.example.com/1")], {
      requiresToken: "TOKENED_TOKEN",
      onSearch: () => {
        called = true
      },
    })
    const missing = await run({ query: "benchy" }, { sources: [tokened], env: {} })
    expect(missing._tag).toBe("Success")
    if (missing._tag !== "Success") return
    expect(called).toBe(false)
    expect(missing.success.sources[0]?.status).toBe("not-configured")
    expect(missing.success.sources[0]?.reason).toContain("TOKENED_TOKEN")
    expect(missing.success.hits).toHaveLength(0)

    const present = await run(
      { query: "benchy" },
      { sources: [tokened], env: { TOKENED_TOKEN: "secret" } },
    )
    expect(present._tag).toBe("Success")
    if (present._tag !== "Success") return
    expect(called).toBe(true)
    expect(present.success.sources[0]?.status).toBe("ok")
    expect(present.success.hits).toHaveLength(1)
  })

  test("given limit 100: should clamp to 50", async () => {
    let seenLimit: number | undefined
    const many = Array.from({ length: 60 }, (_, i) =>
      hit("many", String(i), `https://many.example.com/${i}`),
    )
    const source = fakeSource("many", many, {
      onSearch: (limit) => {
        seenLimit = limit
      },
    })
    const result = await run({ query: "benchy", limit: 100 }, { sources: [source], env: {} })
    expect(result._tag).toBe("Success")
    if (result._tag !== "Success") return
    expect(seenLimit).toBe(50)
    expect(result.success.hits).toHaveLength(50)
  })

  test("given empty query: should fail with InvalidQuery", async () => {
    const source = fakeSource("alpha", [])
    const result = await run({ query: "   " }, { sources: [source], env: {} })
    expect(result._tag).toBe("Failure")
    if (result._tag !== "Failure") return
    expect(result.failure).toBeInstanceOf(InvalidQuery)
    expect(result.failure._tag).toBe("InvalidQuery")
  })

  test("given unknown source id: should fail with InvalidSource naming valid ids", async () => {
    const alpha = fakeSource("alpha", [])
    const beta = fakeSource("beta", [])
    const result = await run(
      { query: "benchy", sources: ["nope"] },
      { sources: [alpha, beta], env: {} },
    )
    expect(result._tag).toBe("Failure")
    if (result._tag !== "Failure") return
    expect(result.failure).toBeInstanceOf(InvalidSource)
    expect(result.failure._tag).toBe("InvalidSource")
    if (result.failure instanceof InvalidSource) {
      expect(result.failure.validIds).toEqual(["alpha", "beta"])
      expect(result.failure.reason).toContain("alpha")
      expect(result.failure.reason).toContain("beta")
    }
  })

  test("given two sources: should interleave round-robin", async () => {
    const alpha = fakeSource("alpha", [
      hit("alpha", "a1", "https://alpha.example.com/a1"),
      hit("alpha", "a2", "https://alpha.example.com/a2"),
      hit("alpha", "a3", "https://alpha.example.com/a3"),
    ])
    const beta = fakeSource("beta", [
      hit("beta", "b1", "https://beta.example.com/b1"),
      hit("beta", "b2", "https://beta.example.com/b2"),
    ])
    const result = await run({ query: "benchy" }, { sources: [alpha, beta], env: {} })
    expect(result._tag).toBe("Success")
    if (result._tag !== "Success") return
    expect(result.success.hits.map((h) => h.id)).toEqual(["a1", "b1", "a2", "b2", "a3"])
  })
})
