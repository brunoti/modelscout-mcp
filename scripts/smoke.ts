import { Effect } from "effect"
import { searchModels } from "../src/search.ts"
import { sources } from "../src/sources/index.ts"

const main = async (): Promise<void> => {
  try {
    const result = await Effect.runPromise(
      searchModels({ query: "benchy", limit: 5 }, { sources, env: process.env }),
    )
    for (const sourceResult of result.sources) {
      console.log(
        `${sourceResult.id}\t${sourceResult.status}\tfound=${sourceResult.found}\tshown=${sourceResult.count}\t${sourceResult.reason ?? ""}`,
      )
    }
  } catch (error) {
    console.error(`smoke failed: ${error instanceof Error ? error.message : String(error)}`)
  }
}

await main()
