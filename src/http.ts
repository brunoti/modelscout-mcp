import { SourceError } from "./types.ts"

export const USER_AGENT = "modelscout-mcp/0.1 (+https://github.com/brunoti/modelscout-mcp)"

export interface RequestInit2 {
  readonly headers?: Record<string, string>
  readonly method?: "GET" | "POST"
  readonly body?: string
  readonly timeoutMs?: number
}

// Shared HTTP helper for adapters. Every failure (network, timeout, non-2xx) becomes a SourceError.
export const fetchText = async (source: string, url: string, init: RequestInit2 = {}): Promise<string> => {
  const response = await request(source, url, init)
  return response.text()
}

export const fetchJson = async (source: string, url: string, init: RequestInit2 = {}): Promise<unknown> => {
  const response = await request(source, url, init)
  const text = await response.text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new SourceError({ source, reason: `invalid JSON from ${new URL(url).host}` })
  }
}

const request = async (source: string, url: string, init: RequestInit2): Promise<Response> => {
  let response: Response
  try {
    response = await fetch(url, {
      method: init.method ?? "GET",
      body: init.body,
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        ...init.headers,
      },
      signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
      redirect: "follow",
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new SourceError({ source, reason: `request to ${new URL(url).host} failed: ${reason}` })
  }
  if (!response.ok) {
    throw new SourceError({ source, reason: `HTTP ${response.status} from ${new URL(url).host}` })
  }
  return response
}
