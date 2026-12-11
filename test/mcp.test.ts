import { expect, test } from "bun:test"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { createServer } from "../src/mcp.ts"

const connect = async () => {
  const server = createServer()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  const client = new Client({ name: "modelscout-test", version: "0.0.0" })
  await client.connect(clientTransport)
  return { client, close: () => client.close() }
}

test("given the MCP server: should expose search_models and list_sources", async () => {
  const { client, close } = await connect()
  try {
    const { tools } = await client.listTools()
    expect(tools.map((tool) => tool.name).sort()).toEqual(["list_sources", "search_models"])
  } finally {
    await close()
  }
})

test("given list_sources: should return every source with its token requirement", async () => {
  const { client, close } = await connect()
  try {
    const result = await client.callTool({ name: "list_sources", arguments: {} })
    const structured = result.structuredContent as { sources: ReadonlyArray<{ id: string; tokenConfigured: boolean }> }
    expect(structured.sources.length).toBeGreaterThanOrEqual(10)
    expect(structured.sources.every((source) => typeof source.tokenConfigured === "boolean")).toBe(true)
  } finally {
    await close()
  }
})

test("given search_models with an unknown source id: should return isError naming the valid ids", async () => {
  const { client, close } = await connect()
  try {
    const result = await client.callTool({
      name: "search_models",
      arguments: { query: "benchy", sources: ["no-such-site"] },
    })
    expect(result.isError).toBe(true)
    const text = (result.content as ReadonlyArray<{ type: string; text?: string }>)
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n")
    expect(text).toContain("no-such-site")
    expect(text).toContain("printables")
  } finally {
    await close()
  }
})
