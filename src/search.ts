import { Effect, Schema } from "effect"
import { SourceError } from "./types.ts"
import type { ModelHit, Source } from "./types.ts"

export class InvalidQuery extends Schema.TaggedError<InvalidQuery>()("InvalidQuery", {
  query: Schema.String,
  reason: Schema.String,
}) {}

export class InvalidSource extends Schema.TaggedError<InvalidSource>()("InvalidSource", {
  source: Schema.String,
  validIds: Schema.Array(Schema.String),
  reason: Schema.String,
}) {}

export type SourceStatus = "ok" | "error" | "not-configured"

export type SourceSearchResult = {
  readonly id: string
  readonly name: string
  readonly status: SourceStatus
  // Hits the site returned for this query, before the merged cap.
  readonly found: number
  // Number of this source's hits that made it into the merged result.
  readonly count: number
  readonly reason?: string
}

export type SearchModelsResult = {
  readonly query: string
  readonly hits: ReadonlyArray<ModelHit>
  readonly sources: ReadonlyArray<SourceSearchResult>
}

export interface SearchModelsInput {
  readonly query: string
  readonly sources?: ReadonlyArray<string>
  readonly limit?: number
}

export interface SearchModelsDeps {
  readonly sources: ReadonlyArray<Source>
  readonly env: Record<string, string | undefined>
}

type SourceOutcome =
  | { readonly source: Source; readonly status: "ok"; readonly hits: ReadonlyArray<ModelHit> }
  | { readonly source: Source; readonly status: "error" | "not-configured"; readonly reason: string }

const clampLimit = (limit: number | undefined): number => {
  if (limit === undefined || !Number.isFinite(limit)) return 10
  return Math.min(50, Math.max(1, Math.trunc(limit)))
}

const reasonOf = (error: unknown): string => {
  if (error instanceof SourceError) return error.reason
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>
    if (record._tag === "SourceError" && typeof record.reason === "string") return record.reason
  }
  if (error instanceof Error) return error.message
  return String(error)
}

const runSource = (
  source: Source,
  request: { readonly query: string; readonly limit: number },
  env: Record<string, string | undefined>,
): Effect.Effect<SourceOutcome> => {
  const tokenVar = source.info.requiresToken
  if (tokenVar !== undefined && !env[tokenVar]) {
    return Effect.succeed({
      source,
      status: "not-configured",
      reason: `set ${tokenVar} to enable ${source.info.id}`,
    })
  }
  return Effect.tryPromise({
    try: () => source.search(request, env),
    catch: (error: unknown) => error,
  }).pipe(
    Effect.map((hits): SourceOutcome => ({ source, status: "ok", hits })),
    Effect.catch((error): Effect.Effect<SourceOutcome> =>
      Effect.succeed({ source, status: "error", reason: reasonOf(error) }),
    ),
  )
}

export const searchModels = (
  input: SearchModelsInput,
  deps: SearchModelsDeps,
): Effect.Effect<SearchModelsResult, InvalidQuery | InvalidSource> =>
  Effect.gen(function* () {
    const query = input.query.trim()
    if (query.length === 0) {
      return yield* new InvalidQuery({ query: input.query, reason: "query must not be empty" })
    }
    const limit = clampLimit(input.limit)

    let selected: ReadonlyArray<Source>
    if (input.sources === undefined || input.sources.length === 0) {
      selected = deps.sources
    } else {
      const validIds = deps.sources.map((source) => source.info.id)
      const byId = new Map(deps.sources.map((source) => [source.info.id, source]))
      const picked: Source[] = []
      for (const id of input.sources) {
        const found = byId.get(id)
        if (found === undefined) {
          return yield* new InvalidSource({
            source: id,
            validIds,
            reason: `unknown source "${id}"; valid sources: ${validIds.join(", ")}`,
          })
        }
        picked.push(found)
      }
      selected = picked
    }

    const outcomes = yield* Effect.all(
      selected.map((source) => runSource(source, { query, limit }, deps.env)),
      { concurrency: "unbounded" },
    )

    // Round-robin merge across sources in selection order, deduped by url.
    const hitLists = outcomes.map((outcome) => (outcome.status === "ok" ? outcome.hits : []))
    const maxLen = hitLists.reduce((max, hits) => Math.max(max, hits.length), 0)
    const hits: ModelHit[] = []
    const seenUrls = new Set<string>()
    const contributed: number[] = hitLists.map(() => 0)
    for (let i = 0; i < maxLen && hits.length < limit; i++) {
      for (let s = 0; s < hitLists.length && hits.length < limit; s++) {
        const list = hitLists[s]
        const hit = list?.[i]
        if (hit === undefined || seenUrls.has(hit.url)) continue
        seenUrls.add(hit.url)
        hits.push(hit)
        contributed[s] = (contributed[s] ?? 0) + 1
      }
    }

    const sourceResults: SourceSearchResult[] = outcomes.map((outcome, index) => {
      const base = {
        id: outcome.source.info.id,
        name: outcome.source.info.name,
        status: outcome.status,
        found: outcome.status === "ok" ? outcome.hits.length : 0,
        count: contributed[index] ?? 0,
      }
      return outcome.status === "ok" ? base : { ...base, reason: outcome.reason }
    })

    return { query, hits, sources: sourceResults }
  })
