# Ghostmaxxing
<!-- coverage-badge:start -->
[![Unit Test Coverage](https://img.shields.io/badge/coverage-86.03%25-green)](coverage/)
<!-- coverage-badge:end -->

[![CI](https://github.com/vecna/ghostmaxxing/actions/workflows/ci.yml/badge.svg)](https://github.com/vecna/ghostmaxxing/actions/workflows/ci.yml)
[![Docs](https://img.shields.io/badge/docs-guides-blue)](https://ghostmaxxing.vecna.eu/docs/)
[![API](https://img.shields.io/badge/API-JSDoc-blue)](https://ghostmaxxing.vecna.eu/docs/jsdoc/)
[![License](https://img.shields.io/badge/license-AGPL--3.0-blue)](#license)

Ghostmaxxing is free software to test face-recognition camouflage. The project opposes biometric mass surveillance. Start with [Ghostyle Showroom](ghostyle-showroom.html) to try a Ghostyle, a digital makeup pattern, on your face.

A result is true for one model, one face and one set of conditions. Read [why a result is not a guarantee](https://ghostmaxxing.vecna.eu/docs/understand/#limits).

## Quickstart

**You need Node.js 24 or later.**

```bash
git clone https://github.com/vecna/ghostmaxxing.git
cd ghostmaxxing
npm ci
npm start            # serves the repository on http://127.0.0.1:8080 and opens /lab.html
```

The tools are static files: HTML, CSS and JavaScript modules. They have no build step. `npm start -- --host 0.0.0.0` makes the server available to a phone on the same network.

## A Ghostyle

A Ghostyle is a makeup pattern in a JSON file: shapes on the points of the MediaPipe face mesh, with colours and gradients. The tools paint it on a face in the camera image. The file contains data and no code.

To write one, read [Write a Ghostyle](https://ghostmaxxing.vecna.eu/docs/develop/ghostyle-authoring.html), save the file as `ghostyles/<id>.json`, add an `{ "id", "url" }` entry to [`ghostyles.json`](ghostyles.json), and read [CONTRIBUTING.md](CONTRIBUTING.md).

## Primary tools

- [Ghostyle Showroom](https://ghostmaxxing.vecna.eu/ghostyle-showroom.html) lets you try patterns on your face and save your favourites. Read the [Showroom guide](https://ghostmaxxing.vecna.eu/docs/guides/ghostyle-showroom.html).
- [Makeup Lab](https://ghostmaxxing.vecna.eu/lab.html) compares real makeup with saved faces, alone or in a workshop.
- [Ghostyle Fuzzer](https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer.html) tests many patterns on a video of one face. It runs with Docker.

## Secondary tools

- [Makeup Inspector](https://ghostmaxxing.vecna.eu/realtime.html): measure the change after each makeup step.
- [Video Analyser](https://ghostmaxxing.vecna.eu/loader.html): compare moments of a recorded makeup video.
- [Ghostyle Editor](https://ghostmaxxing.vecna.eu/ghostyle-player.html): draw a Ghostyle or change one, read the result on your face and upload it.
- [Ghostyle Transfer](https://ghostmaxxing.vecna.eu/ghostyle-transfer.html): make a Ghostyle from two photos of the same face.

Each tool has a guide in the [documentation](https://ghostmaxxing.vecna.eu/docs/).

## Common commands

```bash
npm run check              # validate the Ghostyles, then run the unit tests
npm test                   # unit tests, then browser tests (run "npm run prepare:e2e" one time before)
npm run docs:functional    # build the documentation pages into docs/
npm run docs               # build the API reference into docs/jsdoc/
npm run docs:all           # the two builds above
npm run htmls              # build all generated pages
npm run validate:ghostyles   # check ghostyles/ and ghostyles.json
```

[Maintain](https://ghostmaxxing.vecna.eu/docs/maintain/) lists each script, its options and the files that it changes. The source of that page is `docs-src/en/maintain.body.html`.

To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md). Coding agents: read [AGENTS.md](AGENTS.md).

To let an AI agent run the Ghostyle Fuzzer, use the MCP server in [`agent/`](agent/README.md).

## Translations

The interface strings for English, Italian and Portuguese are in `lab-js/i18n.js`. After you add a string, run `npm run i18n:extract`. [`translations/README.md`](translations/README.md) has the procedure.

## Data

- The camera image, the face detection and the face comparison stay in the browser.
- The models and the libraries are in `lab-js/vendor/`. The tools do not load them from a CDN.
- Saved faces and upload receipts are in the browser `localStorage`. The start images of the faces and the captures of the Makeup Inspector are in IndexedDB. The faces, their images and the captures are deleted after 24 hours, unless the person changes it in [Saved Faces](https://ghostmaxxing.vecna.eu/saved-faces.html).
- The Makeup Lab and the Ghostyle Editor can upload a clip to the server after consent. Ghostyle Showroom, the Ghostyle Editor and Ghostyle Transfer can send a Ghostyle file, which has no picture. The Ghostyle Fuzzer can publish a summary or send selected face pictures for research after separate consent.

[Data protection](https://ghostmaxxing.vecna.eu/data-protection.html) lists what the server receives.

## Reports about face recognition in public space

Share information about how face recognition is used through [Confidential Disclosure](https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4). Read the [safety check-up from NINA's Universal Union](https://sindacato.nina.watch/en/ghostati/report/) first.

## Datasets

- [`projects/PROJECTS.json`](projects/PROJECTS.json): related products, prototypes and practices. Rules: [`projects/CONTRIBUTING-PROJECTS.md`](projects/CONTRIBUTING-PROJECTS.md). Build the page with `npm run update:projects`.
- [`references/REFERENCES.json`](references/REFERENCES.json): research, artworks and campaigns. Rules: [`references/NOTES.md`](references/NOTES.md). Build the page with `npm run update:references`.
- The two datasets also make [`genealogy.html`](genealogy.html). After you change one of them, run `npm run update:genealogy`.

## Host the tools on another domain

You can serve the tools from a subfolder. NINA serves them below `/ghostati/`. `lab-js/backend-url.js` selects the backend: `http://localhost:4040` on localhost, the same origin on the production host, and `https://ghostmaxxing.vecna.eu` on all other hosts. The models stay with the tools. A private receipt link stays on the site that made it, and its delete request goes to the backend. The backend must permit cross-origin `POST` and `DELETE` and the `X-Delete-Token` header.

## Provenance

Ghostmaxxing comes from Ghòstati, a workshop on adversarial makeup by NINA.watch. The first Italian workshop version is frozen at [sindacato.nina.watch/ghostati/](https://sindacato.nina.watch/ghostati/) and is not part of this repository.

The list of changes is in [CHANGELOG.md](CHANGELOG.md).

## License

Ghostmaxxing code and the Ghostyles supplied with it are licensed under [AGPL-3.0-or-later](extension/licenses/AGPL-3.0.txt). Third-party libraries retain their own licenses.
