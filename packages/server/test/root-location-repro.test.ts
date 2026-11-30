import { expect } from "bun:test"
import path from "node:path"
import { Effect } from "effect"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerFetch } from "../src/fetch"

it.live("diagnoses issue 63863: project creation from a root working directory", () =>
  Effect.gen(function* () {
    const config = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-root-repro-")))
    const previous = process.cwd()
    const root = path.parse(previous).root
    yield* Effect.acquireRelease(
      Effect.sync(() => process.chdir(root)),
      () => Effect.sync(() => process.chdir(previous)),
    )
    const handler = yield* ServerFetch.make({
      app: { version: "test-version" },
      database: { path: ":memory:" },
      config: { project: false, directory: config.path },
      models: { fetch: false },
      fs: { filewatcher: false, fff: false },
    })
    const request = (endpoint: string) =>
      Effect.promise(() => handler(new Request("http://opencode.local" + endpoint)))
    const projects = () =>
      Effect.gen(function* () {
        const response = yield* request("/api/project")
        expect(response.status).toBe(200)
        return (yield* Effect.promise(() => response.json())) as { canonical: string }[]
      })
    const before = yield* projects()
    expect(before.some((project) => project.canonical === root)).toBe(false)
    const missing = yield* request("/api/session/ses_missing/inbox")
    expect(missing.status).toBe(404)
    const afterMissing = yield* projects()
    const agents = yield* request("/api/agent")
    expect(agents.status).toBe(200)
    const afterAgent = yield* projects()
    console.log("ISSUE_63863_BASELINE", JSON.stringify({
      root,
      unknownSessionCreatesRoot: afterMissing.some((project) => project.canonical === root),
      directorylessAgentCreatesRoot: afterAgent.some((project) => project.canonical === root),
    }))
  }),
)
