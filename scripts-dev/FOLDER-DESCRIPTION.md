# scripts-dev

This folder contains the repository's maintenance, validation, and project-generation scripts. These are not runtime app code; they support local development, static analysis, build output generation, and documentation/packaging workflows for Ghostmaxxing.

Most files here are intended to be included in code2prompt or used by maintainers when preparing repo updates, validating Ghostyle plugins, refreshing generated assets, or exporting text for review. One script is intentionally excluded from the main code2prompt output because it manipulates the localization catalog rather than application logic.

Related-project generation lives beside its data in `projects/`, mirroring the existing `references/` convention. `projects/validate-projects.js` checks the minimal catalogue and local media; `projects/build-projects-page.js` overwrites `projects/index.html` from the JSON and template. They are documented in `projects/CONTRIBUTING-PROJECTS.md` rather than duplicated here.

## Script roles

- `video-loader.cjs` — drives the seekable local-video analyser through Playwright, writes report HTML/JSON, selected JPEG evidence, and a separate versioned NDJSON technical log. Its `extract-clips` command can later reprocess that log with the original source and ffmpeg. It does not create fake-camera or Y4M inputs.

- `lab-capture.cjs` — drives the Lab in a headless browser with a picture or video in place of the webcam (converted to Y4M with ffmpeg). `render` draws the Lab's layers and a Ghostyle on one picture, `measure` reports the recognition distance between a baseline and a dazzled picture, `shots` captures the workshop screenshots; `--debug` dumps page state. Results do not establish protection against external systems.

- `false-positives.cjs` — the false-positive analysis. `measure` gives each image of a face set (default: `../gstmxx-backend/storage/research/false-positives/v0.1`, in the backend checkout beside this repository) to the lab's face-api build in a headless browser, clean and with each Ghostyle painted on it; `analyse` compares all the descriptors (own distance, other distance, false matches, the four results of a search, the effect of the gallery size) and writes `results.json`; `page` writes `research-false-positives.html`. `--engine` measures with another recognition model and writes files of its own (`measurements.<engine>.json`, `results.<engine>.json`). Support files and the synthetic face generator are in `false-positives/`.

- `ghostyle-list.cjs`: the Ghostyle files behind the ids `all`, `controls` or one name, for `false-positives.cjs` and `ghostyle-fuzz.cjs models`. It also saves a checked snapshot of Ghostyles from both lists on ghostmaxxing.vecna.eu for the fuzzer.

- `research/`: the scripts and the data of the experiments of `tutorials/research-to-be-done.md`, one folder for each experiment, with its own `FOLDER-DESCRIPTION.md`. The tools and the site do not use them. One file has a second use: the report of the Ghostyle Fuzzer reads `research/match-threshold/thresholds.json`.

- `recognition-models/`: the other recognition models for `false-positives.cjs --engine` and `ghostyle-fuzz.cjs models`, YuNet with SFace and SCRFD with ArcFace. `recognition-models/setup.mjs <engine>` downloads the model files, which are not in the repository.

- `extension-build.cjs` — build steps of the Ghostmaxxing research browser extension in `extension/`. `vendor` copies the MediaPipe release files from `lab-js/vendor/` and refuses a file whose SHA-256 is not the one of the official release; `check` tests the manifest, the file list and the code rules that a store reviewer checks (no remote code, one permission, one origin); `zip` writes a reproducible package to `build/extension/`, or a development package for another server with `--origin`. No source file is transformed.

- `mark-ai-images.cjs` — visibly stamps synthetic JPEG/PNG fixtures with a configurable `AI Gen` corner badge using node-canvas, the committed Atkinson Bold font and `styles/tokens.css`. Defaults to `tests/fixtures/synthetic-faces/`; compares visible pixels before overwriting, skips an existing badge (including other sizes), supports `--dry-run`, and atomically replaces unmarked images. JPEG is re-encoded and source metadata is not preserved. See `README.md` for commands and detection limits.

- `build-codemap.js` — builds the script map: for every maintainer script a person can run directly (the `node …`/`python3 …` commands in `package.json` and the executables in this folder) it parses the source without running it and records the header summary, the command-line options and subcommands, the functions `main()` calls, and every file, folder, program, server and network side effect with the gating option. It writes `codemap/codemap.json` and one Mermaid flowchart per script under `codemap/mmd/`. Static analysis, one call deep; not a runtime trace.

- `build-codemap-html.js` — injects the script-map JSON into `codemap/codemap-template.html` and writes `codemap/codemap.html`, a viewer with one flowchart, an options table and a side-effect table per script. The flowcharts are drawn by Mermaid loaded from a CDN; without it the page shows the same flow as text.

- `slides-build.cjs` — builds each slide deck `slides/<name>.md` into `slides/<name>.html` with `slides/template.html`: it reads the front matter, resolves the `<!-- include: -->` lines, gives each slide the ground colour of its class and puts the Markdown in the page for the Markdown plugin of the reveal.js copy in `slides/vendor/reveal/`. `--check` fails when a built page is old or when the Markdown names a missing file. `npm run slides`.

- `build-functional-docs.cjs` — builds the hand-authored, translatable functional documentation from `docs-src/en/`. It supplies shared public-site chrome and documentation navigation, writes the static pages under `docs/`. It does not generate the separate JSDoc reference under `docs/jsdoc/`.

- `colour-inventory.cjs` — lists the colours that each tool and each group of files uses: hexadecimal values, `rgb()`, `hsl()`, colour names and custom properties, from each tracked CSS, HTML, SVG and JavaScript file. It follows the links of each tool page to find the files of the tool, compares each colour with the `--gm-*` tokens, and lists each SVG illustration with the files that name it. `--write` writes `styles/colour-inventory.json` and the two generated sections of `visual-styleguide.html`; `--check` compares them with the repository and writes nothing.

- `build-logo.cjs` — writes all logo files from one geometry: the marks, small cuts, logotypes and icons in `images/logo/`, and `apple-touch-icon.png` and `favicon.ico` in `web-files/`. With `--check` it compares the SVG files and the mark of the Makeup Inspector capture watermark with the geometry and writes nothing.

- `code2prompt.js` — generates filtered prompt bundles for AI tooling. It defines namespace-based include/exclude rules for design work, lab/runtime work, testing, copy review, repo map summaries, and a full snapshot safety-net export.

- `capture-doc-screenshots.cjs` — drives the released Lab and Video Analyser interfaces with Playwright and committed media fixtures. It writes localized, repeatable screenshots plus `manifest.json` and a Markdown index under `docs/assets/screenshots/`. Each manifest entry records the PNG dimensions, aspect ratio, byte size, capture crop, and source viewport. Pass `--include-brush` to add a separate, scripted Face Brush example; it is excluded from the default documentation run because it demonstrates an optional authoring workflow rather than a core result.

- `extract-i18n-pot.cjs` — extracts the translation strings from `lab-js/i18n.js` and writes the POT and CSV summary files into `translations/`. It is intentionally excluded from the main prompt bundles because it operates on the localization catalog and translation-maintenance artifacts, not on the live app logic.

- `extract-text-only.js` — extracts user-facing text from HTML pages and structured data files into a reviewable Markdown report. It is used to audit copy, labels, metadata, and alt/aria text without sending the full inline SVG-heavy HTML to a review process.

- `install-client-interface.cjs` — copies the runtime web app files into a sibling backend/client-interface target directory. It is a packaging/install script used to prepare a client interface bundle for a backend deployment or local integration target.

- `sync-version.cjs` — gives each file of the repository the version of `package.json`. `npm version patch|minor|major` runs it (`version` in `package.json`), and it writes the heading of the release in `CHANGELOG.md`. `npm run validate:version` checks the files and refuses a script that has a version of its own. `tests/unit/version.test.js` runs the same check.
- `static-server.cjs` — dependency-free static file server (node:http) for the repository. `npm start`, `npm run serve` and the Playwright e2e web server run it as a CLI; `lab-capture.cjs`, `video-loader.cjs` and `capture-doc-screenshots.cjs` start it on a free port through `startStaticServer()`. GET/HEAD only, `Cache-Control: no-store`, byte ranges for video seeking, no directory listings, binds to 127.0.0.1 unless `--host` says otherwise.

- `test-upload-consent-post.cjs` — sends a multipart upload request that mirrors the app's consented clip upload flow. It is a local debugging aid for checking the backend upload endpoint, payload shape, and consent metadata without needing to trigger the browser UI.

- `update-coverage-badge.js` — refreshes the coverage badge block in the main `README.md` using the latest Vitest JSON report. It updates only the badge section and leaves the surrounding documentation intact.

- `validate-ghostyle.mjs` — checks JSON Ghostyle files with `lab-js/ghostyle-format.mjs` and that each file name is its id. With `--all` it checks `ghostyles/` and `ghostyles.json` together: entries, unique ids, a file for each entry and an entry for each file.

## Typical maintenance workflow

This folder supports the repo's operational lifecycle:

- generate architecture views and map the codebase,
- capture localized interface states for the functional documentation,
- validate plugin compliance,
- update generated branding assets,
- export text for review,
- refresh coverage metadata,
- and prepare outputs for backend/client deployment.

In short, `scripts-dev/` is the operational support layer behind the app: it turns source files, translations, and generated assets into maintainable, reviewable, and deployable outputs.

`face-check-gif.html` has the frames of the animated face check for social networks: the two steps, detection and matching, with the mark of `styles/face-check.css`. `build-face-check-gif.cjs` takes one picture of each frame with Playwright and makes `images/social/face-check.gif` and `face-check-square.gif` with ffmpeg. The animation has no distance and no measurement.
