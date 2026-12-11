import { Schema } from "effect"

// Shared contract. Every source adapter and the MCP layer depend on this file.
// Change it only in the core phase; adapters must not redefine these shapes.

export const ModelHit = Schema.Struct({
  source: Schema.String, // SourceInfo.id, e.g. "printables"
  id: Schema.String, // site-native model id, as a string
  title: Schema.String,
  url: Schema.String, // canonical absolute https URL of the model page
  author: Schema.optionalKey(Schema.String),
  thumbnailUrl: Schema.optionalKey(Schema.String),
  license: Schema.optionalKey(Schema.String),
  likes: Schema.optionalKey(Schema.Number),
  downloads: Schema.optionalKey(Schema.Number),
  tags: Schema.optionalKey(Schema.Array(Schema.String)),
})
type ModelHitValue = typeof ModelHit.Type
// Mutable view: adapters build a hit and then fill optional fields.
export type ModelHit = { -readonly [K in keyof ModelHitValue]: ModelHitValue[K] }

export class SourceError extends Schema.TaggedError<SourceError>()("SourceError", {
  source: Schema.String,
  reason: Schema.String,
}) {}

export interface SourceInfo {
  readonly id: string // stable slug, lowercase, [a-z0-9-]
  readonly name: string // display name
  readonly homepage: string // https URL of the site
  readonly access: "public-api" | "html-scrape"
  readonly requiresToken?: string // env var name; when set and missing, the source reports "not-configured"
}

export interface SearchRequest {
  readonly query: string // already trimmed, non-empty
  readonly limit: number // 1..50; adapters return at most this many hits
}

export interface Source {
  readonly info: SourceInfo
  // Resolves with hits. Rejects with SourceError on any failure (network, HTTP status, parse).
  // Use fetchText/fetchJson from ../http.ts; never use Date.now or Math.random for content.
  readonly search: (request: SearchRequest, env: Record<string, string | undefined>) => Promise<ReadonlyArray<ModelHit>>
}
