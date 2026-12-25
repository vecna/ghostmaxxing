# Contributing to Ghostmaxxing

**Open an issue before you start a change that is larger than one Ghostyle, one page of text or one bug.** Then the maintainer can tell you if the change fits the project.

If a coding agent writes part of your change, it must follow [AGENTS.md](AGENTS.md). You are responsible for all of the change.

## Set up

You need Node.js 24 or later.

```bash
git clone https://github.com/vecna/ghostmaxxing.git
cd ghostmaxxing
npm ci
npm start          # serves the repository on http://127.0.0.1:8080
npm run check      # validates the Ghostyles, then runs the unit tests
```

## What you can contribute

| Contribution | Files to change | Rules | Check before the pull request |
|---|---|---|---|
| A Ghostyle | `ghostyles/`, `ghostyles.json` | [Write a Ghostyle](https://ghostmaxxing.vecna.eu/docs/develop/ghostyle-authoring.html) | `npm run validate:ghostyle -- ghostyles/<file>.js` |
| Text of a page or a guide | Root `*.html`, `docs-src/en/*.body.html` | [`tutorials/brand-voice.md`](tutorials/brand-voice.md) | `npm run docs:functional`, then read the page in the browser |
| Code of a tool | `lab-js/`, `styles/`, `tests/` | [Develop](https://ghostmaxxing.vecna.eu/docs/develop/) | `npm test` |
| A maintenance script | `scripts-dev/`, `docs-src/en/maintain.body.html` | [Maintain](https://ghostmaxxing.vecna.eu/docs/maintain/) | `npm run check`, `npm run codemap` |
| A translation | `lab-js/i18n.js` | [`translations/README.md`](translations/README.md) | `npm run i18n:extract` |
| A related project | `projects/PROJECTS.json` | [`projects/CONTRIBUTING-PROJECTS.md`](projects/CONTRIBUTING-PROJECTS.md) | `npm run update:projects` |
| A reference | `references/REFERENCES.json` | [`references/NOTES.md`](references/NOTES.md) | `npm run update:references`, `npm run update:genealogy` |

These things do not come through a pull request:

- A security problem: read [SECURITY.md](SECURITY.md).
- A result of the Ghostyle Fuzzer: publish the summary from the fuzzer page to [Public Research](https://ghostmaxxing.vecna.eu/research.html).
- A clip of your makeup: upload it from the Makeup Lab or the Ghostyle Editor.
- A Ghostyle for the public list, without a change to this repository: select **Upload new Ghostyle** in the Ghostyle Editor or in Ghostyle Transfer.
- Information about a face-recognition system in use: [Make a Confidential Disclosure](https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4). Read the [NINA safety check-up](https://sindacato.nina.watch/en/ghostati/report/) first.

## Add a Ghostyle

1. Read [Write a Ghostyle](https://ghostmaxxing.vecna.eu/docs/develop/ghostyle-authoring.html). A Ghostyle is a JSON file.
2. Make the file in the Ghostyle Editor (`http://127.0.0.1:8080/ghostyle-player.html`) with the brush and **Bake to JSON**, or write it in a text editor.
3. Save it as `ghostyles/your-id.json`. The `id` in the file must be `your-id`.
4. Add one line to [`ghostyles.json`](ghostyles.json). Do not add other fields.
   ```json
   { "id": "your-id", "url": "ghostyles/your-id.json" }
   ```
5. Run the validator and correct each error.
   ```bash
   npm run validate:ghostyles
   ```
6. Try it in the Ghostyle Editor.
7. Open a pull request with a screenshot or a short clip of the Ghostyle on a face.

Rules for a Ghostyle:

- Write a `generator` with the `tool` that made the file. If the Ghostyle comes from another Ghostyle, write its id in `parent`. A Ghostyle has no name and no description: the id identifies it.
- Write a `measured` field only if a tool measured this file. Do not copy a result from another file.

## Change text

- Use the tool names and the writing rules in [`tutorials/brand-voice.md`](tutorials/brand-voice.md).
- The guides are in `docs-src/en/`. Do not edit the files in `docs/`: `npm run docs:functional` builds them.
- Each page has its own copy of the header and the footer. If you change a menu, change all the copies. [Maintain](https://ghostmaxxing.vecna.eu/docs/maintain/#navigation) has the list.
- Write the limits statement in one place only: [why a result is not a guarantee](https://ghostmaxxing.vecna.eu/docs/understand/#limits). Other pages link to it.

## Change code

- Add or change a test with the code. `npm run test:unit` runs the unit tests. `npm run prepare:e2e` installs the browser one time, then `npm run test:e2e` runs the browser tests.
- Put each new interface string in `lab-js/i18n.js` with `en`, `it` and `pt`. Then run `npm run i18n:extract`.
- Do not add a dependency or a file from a CDN without an issue first. The models and the libraries are in `lab-js/vendor/`.
- The camera image and face descriptors stay in the browser. The Makeup Lab and Ghostyle Editor upload clips through `lab-js/upload-consent.js` after consent. Ghostyle Showroom, Ghostyle Editor and Ghostyle Transfer send a Ghostyle file, without a picture, through `lab-js/ghostmaxxing/api.js`. The Ghostyle Fuzzer can send a summary or selected face pictures after separate consent.
- The match threshold is 0.60 in all the tools. A distance at or below 0.60 is a match. [Develop](https://ghostmaxxing.vecna.eu/docs/develop/#lab-runtime) lists the four places.
- If you change what a tool does, change its guide in the same pull request.

## The pull request

- One subject for each pull request.
- Say what you changed, why, and how you tested it.
- **Use the image of a person only if that person agreed to this publication.** The synthetic faces in `tests/fixtures/synthetic-faces/` are available for tests and screenshots.
- Describe the measured result only: the tool, the threshold and the conditions. Do not claim that a Ghostyle protects a person.
- Do not commit the generated files that Git ignores: `docs/`, `codemap/`, `coverage/`, `test-results/`.
- `projects/index.html`, `references/index.html` and `genealogy.html` are generated and are in the repository. Build them and commit them with the JSON file that you changed.
- Your contribution has the license of the project: AGPL-3.0-or-later.

## Review

A maintainer reads the full change. A Ghostyle is JavaScript that runs in the browser, thus the maintainer reads the full file, runs it in the Ghostyle Editor and checks the header before the merge.
