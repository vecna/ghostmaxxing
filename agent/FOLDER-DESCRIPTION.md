# agent/

An MCP server (Model Context Protocol): the tool that an AI agent uses to run
the Ghostyle Fuzzer and to read the public Ghostyle catalogue. It is a separate
npm package, `ghostmaxxing-mcp`, with its own `package.json` and its own
dependencies. The tools of the site do not use it, and the site installer does
not copy it.

- `bin/ghostmaxxing-mcp.mjs` is the entry point. An MCP client starts it and
  talks to it on stdin and stdout.
- `src/server.mjs` registers the tools (`fuzzer_*`, `catalogue_*`,
  `research_*`, `reference`) and the prompt `find_ghostyle`.
- `src/fuzzer.mjs` calls the HTTP interface of
  `scripts-dev/localfuzzer/server.cjs` on `127.0.0.1:11111`. A change of that
  interface needs a change here.
- `src/catalogue.mjs` reads `/api/ghostyles` and `/api/fuzzer-results` of the
  backend. Read only.
- `src/reference.mjs` holds the texts that explain the numbers and the limits.
  They repeat facts of `docs-src/en/`: change the two together.
- `test/server.test.mjs` runs with `npm test` in this folder (`node --test`),
  against a false fuzzer and a false backend. The root `npm test` does not run
  it; `npm run agent:test` does.
- `server.json` is the entry for the MCP Registry. Its version is the
  version of the repository: `npm version` in the root writes it.

Privacy: a tool result goes to the model of the agent, images of the face
included. `README.md` says this to the user and explains how to publish.
