# modelscout-mcp

An MCP server (stdio) that searches public 3D-model catalogues in one call. One query, merged and deduplicated hits from many sites, plus a per-site status report. Results link to the original model pages; nothing is downloaded or mirrored.

Tools:

- `search_models` `{ query, sources?, limit? }`: searches the selected sites in parallel (default: all, `limit` 10, max 50). A failing site does not fail the search; its status and reason come back in `sources`.
- `list_sources`: every site with its access type and whether its token (if any) is configured.

## Sites

Checked live with the query `benchy` from a plain HTTP client (no browser). Every site returns results except Poly Haven, which has no `benchy` asset (it is reachable and returns for other queries).

| id | site | access |
| --- | --- | --- |
| `printables` | Printables | public GraphQL |
| `makerworld` | MakerWorld | public search API |
| `sketchfab` | Sketchfab | public API v3 |
| `polyhaven` | Poly Haven | public asset listing, filtered client-side (CC0) |
| `myminifactory` | MyMiniFactory | site search API |
| `pinshape` | Pinshape | HTML |
| `poly-pizza` | Poly Pizza | HTML |
| `creality-cloud` | Creality Cloud | smart-search JSON API |
| `cubebrush` | Cubebrush | HTML |
| `3dexport` | 3DExport | HTML |
| `3dsky` | 3DSky | HTML |
| `thingiverse` | Thingiverse | API, needs `THINGIVERSE_TOKEN` (not verified live: no token) |

Some sites block plain HTTP clients from this machine (Cloudflare, DataDome, AWS WAF) or are not searchable without a browser. They are not shipped: Cults3D, Thangs, CGTrader, Free3D, TF3DM, Smithsonian 3D, Clara.io, Archive3D, BlendSwap, NASA 3D Resources. Site availability changes; `bun run smoke` shows what works today.

Hit counts can differ between runs. `sources[].found` is what the site returned; `sources[].count` is how many of those made the merged `limit`.

## Install and run

Requires Bun 1.3+.

```sh
git clone git@github.com:brunoti/modelscout-mcp.git
cd modelscout-mcp
bun install
bun run start            # stdio MCP server
bun run smoke            # live check of every site for "benchy"
bun run test
bun run typecheck
```

MCP client configuration (example, Claude Code / OMP style):

```json
{
  "mcpServers": {
    "modelscout": {
      "command": "bun",
      "args": ["run", "/absolute/path/to/modelscout-mcp/src/main.ts"],
      "env": { "THINGIVERSE_TOKEN": "optional" }
    }
  }
}
```

Logs go to stderr; stdout is the MCP protocol.

## Adding a site

1. Create `src/sources/<id>.ts` exporting `source: Source` (see `src/types.ts`). Keep a pure `build…SearchUrl` and `parse…Search` pair so the parser is testable from a recorded response.
2. Record a real response into `src/fixtures/<id>-search.<ext>` and add `test/sources/<id>.test.ts`.
3. Register it in `src/sources/index.ts`.

Adapters must reject with `SourceError` on any failure. They must not fabricate fixtures.

## Use responsibly

Each site has its own terms of service. This tool sends one search request per site per query and returns links, not files. Do not use it for bulk scraping; respect rate limits and each site's terms. Model licences are shown as the site reports them, not checked by this tool.

## License

MIT. See [LICENSE](LICENSE).
