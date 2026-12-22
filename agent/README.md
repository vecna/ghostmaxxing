# Ghostmaxxing for AI agents

This folder contains an **MCP server**. With it, an AI agent can run the Ghostyle Fuzzer on your computer, read the results, and read the public Ghostyle catalogue.

**The agent sees what the tools return. That includes images of the face in your video, which go to the company that runs the model.** Read [Data](#data) before you use it.

## What an "agent" is, and what you publish

An agent is an AI model that can call tools: Claude, ChatGPT, or a program that you write. You do not publish an agent. **You publish a tool that agents can use.** The standard form of such a tool is an MCP server (Model Context Protocol): a small program that tells the agent which functions exist and runs them when the agent calls them.

This folder is that program. A person installs it one time in an AI application (the "client"). Then the person can write "find a Ghostyle for the face in this video", and the model does the steps.

```
person  ->  AI application (client)  ->  this MCP server  ->  Ghostyle Fuzzer (Docker, on your computer)
                                                          ->  ghostmaxxing.vecna.eu (public catalogue, read only)
```

## What the agent can do

| Tool | What it does | Where it works |
|---|---|---|
| `fuzzer_status` | Checks that the Ghostyle Fuzzer runs. Lists the presets, the recipes and the face zones. | Your computer |
| `fuzzer_start_job` | Starts a job on a video, with a preset or with its own list of recipes. | Your computer |
| `fuzzer_get_job` | Reads the progress of a job and, when there are results, the best Ghostyles with their scores. | Your computer |
| `fuzzer_list_jobs` | Lists the jobs. | Your computer |
| `fuzzer_get_ghostyle` | Reads one Ghostyle: scores, result on each pose, and an image of it on the face. | Your computer |
| `fuzzer_save_ghostyle` | Writes the `.json` file and the image of one Ghostyle to a folder. | Your computer |
| `fuzzer_cancel_job` | Stops a job. | Your computer |
| `fuzzer_job_log` | Reads the end of the log of a job. | Your computer |
| `catalogue_list_ghostyles`, `catalogue_get_ghostyle` | Read the published Ghostyles. | Public server |
| `research_list_results`, `research_get_result` | Read the summaries in Public Research. | Public server |
| `reference` | Returns fixed texts: the meaning of the numbers, the limits of a result, how to record the video, the names of the tools. | No network |

The server also has one prompt, `find_ghostyle`, with the usual sequence of steps.

The agent cannot publish a summary to Public Research. That needs the consent of a person, on the page of the fuzzer.

## Use it from this repository

You need Node.js 20 or later, and the Ghostyle Fuzzer on your computer.

1. Start the Ghostyle Fuzzer. The [guide](https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer.html) has the details.
   ```bash
   docker run -d --name ghostmaxxing -p 127.0.0.1:11111:11111 --shm-size=1g --stop-timeout 120 -v ghostmaxxing-data:/data ghcr.io/vecna/ghostmaxxing:latest
   ```
2. Install the packages of this folder.
   ```bash
   cd agent
   npm ci
   npm test
   ```
3. Add the server to your AI application. Most applications use this form in their MCP settings. Replace the path with the path on your computer.
   ```json
   {
     "mcpServers": {
       "ghostmaxxing": {
         "command": "node",
         "args": ["/path/to/ghostmaxxing/agent/bin/ghostmaxxing-mcp.mjs"]
       }
     }
   }
   ```
   In Claude Code, the command is:
   ```bash
   claude mcp add ghostmaxxing -- node /path/to/ghostmaxxing/agent/bin/ghostmaxxing-mcp.mjs
   ```
   The documentation of your application says where its MCP settings are: <https://modelcontextprotocol.io/docs/develop/connect-local-servers>
4. Start the application again and write, for example: "Use Ghostmaxxing to find a Ghostyle for the face in /home/me/videos/face.mp4".

To see the tools without an AI application, use the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node bin/ghostmaxxing-mcp.mjs
```

## Settings

Set these environment variables in the MCP settings of the application (the `env` field), if you need them.

| Variable | Default | Meaning |
|---|---|---|
| `GHOSTMAXXING_FUZZER_URL` | `http://127.0.0.1:11111` | Address of the Ghostyle Fuzzer on your computer. |
| `GHOSTMAXXING_API_URL` | `https://ghostmaxxing.vecna.eu` | Address of the public server. |
| `GHOSTMAXXING_VIDEO_DIR` | not set | If set, the agent can use videos from this folder only. |
| `GHOSTMAXXING_OUTPUT_DIR` | `~/ghostmaxxing-ghostyles` | Folder where `fuzzer_save_ghostyle` writes. |

## Data

The web tools of Ghostmaxxing keep the camera image in the browser. **This server is different, because an AI model reads the results.**

- **Your video** goes from your disk to the Ghostyle Fuzzer on your computer. This server does not send the video to the model or to the internet.
- **Scores, colours, head angles and the log** go to the model.
- **Images go to the model.** `fuzzer_get_ghostyle` returns a picture of the face in the video with the Ghostyle on it. The agent can ask for no image (`image: "none"`), but you do not control what it asks.
- **The path of your video** and the names of your files go to the model.
- **The public server** receives only requests to read the catalogue and Public Research. It receives nothing about your video.

The company that runs the model receives the items above, under its own privacy terms. If you do not accept that, use a model that runs on your computer, or use the page of the fuzzer and no agent.

To limit the agent: set `GHOSTMAXXING_VIDEO_DIR` to one folder, and use an AI application that asks you before each tool call.

Use a video only if the person in it agreed to the test.

## How to publish

There are three steps. Each step makes the tool easier to find and to install. You can stop after each one.

### Step 1: publish the package on npm

After this step, a person installs the tool with one line, without this repository.

1. Make an account on <https://www.npmjs.com/> and run `npm login`.
2. Check the name and the version in `package.json`. The name `ghostmaxxing-mcp` was free on 9 December 2026.
3. In this folder, run:
   ```bash
   npm test
   npm publish --access public
   ```

Then the MCP settings of a user become:

```json
{
  "mcpServers": {
    "ghostmaxxing": {
      "command": "npx",
      "args": ["-y", "ghostmaxxing-mcp"]
    }
  }
}
```

The MCP server has the version of the Ghostmaxxing repository. For each new version: run `npm version patch` in the repository root (it changes `package.json`, `package-lock.json` and `server.json` here), then run `npm publish` again in `agent/`.

### Step 2: list it in the MCP Registry

The MCP Registry is the public list where AI applications and catalogue sites find MCP servers. It keeps the description only: the code stays on npm. The registry was in preview in December 2026, thus its rules can change. Its guide: <https://modelcontextprotocol.io/registry/quickstart>

1. Do step 1 first. The registry checks that the npm package has the `mcpName` field. It is in `package.json`: `io.github.vecna/ghostmaxxing`.
2. Install the publisher tool:
   ```bash
   curl -L "https://github.com/modelcontextprotocol/registry/releases/latest/download/mcp-publisher_$(uname -s | tr '[:upper:]' '[:lower:]')_$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/').tar.gz" | tar xz mcp-publisher && sudo mv mcp-publisher /usr/local/bin/
   ```
3. In this folder, run:
   ```bash
   mcp-publisher validate        # checks server.json
   mcp-publisher login github    # log in as the GitHub user "vecna"
   mcp-publisher publish
   ```

The name starts with `io.github.vecna/`, thus only the GitHub account `vecna` can publish it. If a different account publishes, change the name in `package.json` (`mcpName`) and in `server.json` (`name`).

### Step 3: tell people

- Add the two JSON blocks above to the documentation of the site.
- Client applications have their own lists and their own one-click formats. For example, Claude Desktop installs a local server from a bundle file (`.mcpb`). This folder does not contain a bundle. See <https://github.com/modelcontextprotocol/mcpb> if you want one.

### What is not here

- **A server on the internet.** This server runs on the computer of the user, because the Ghostyle Fuzzer is there. A public MCP server for the catalogue only is possible: it would be one route in `gstmxx-backend`.
- **A complete agent.** The model, the conversation and the decisions are in the AI application of the user. The prompt `find_ghostyle` and the `reference` texts tell the model how to do the task.

## Files

| File | Content |
|---|---|
| `bin/ghostmaxxing-mcp.mjs` | The program that the AI application starts. It talks MCP on stdin and stdout. |
| `src/server.mjs` | The list of tools and the prompt. |
| `src/fuzzer.mjs` | Requests to the Ghostyle Fuzzer on this computer. |
| `src/catalogue.mjs` | Requests to the public server. |
| `src/reference.mjs` | The fixed texts. Keep them in agreement with the documentation. |
| `test/server.test.mjs` | Tests with a false fuzzer and a false public server. |
| `server.json` | The description for the MCP Registry. |

The server uses the HTTP interface of `scripts-dev/localfuzzer/server.cjs`. If that interface changes, change `src/fuzzer.mjs` and the tests.
