# extension

This folder contains the Ghostmaxxing research browser extension for Firefox and Chrome (Manifest V3). It is an experiment for the research on false positives, and the site does not link to it.

While its popup is open, the extension captures the visible tab, finds faces with MediaPipe and shows them. The person selects up to 8 pictures of one actor from a film, writes the name of the actor and the title of the film, and sends the set to `POST /api/face-sets` of `gstmxx-backend`, the route that the Ghostyle Fuzzer uses. The manifest of these sets has `source: "film"` and a label, and no consent fields.

The code is plain JavaScript without a build step: `popup.js` (the page and the requests), `lib/frames.js` (pure rules, tested by `tests/unit/extension-frames.test.js`), `lib/detector.js` (MediaPipe) and `config.js` (addresses). The one third-party library, MediaPipe Tasks Vision, is not in this folder in the repository: `npm run extension:vendor` copies its release files from `lab-js/vendor/` into `extension/vendor/`, which git ignores. `third-party.json` and `THIRD-PARTY.md` record the release, the files and their SHA-256.

`npm run extension:zip` (`scripts-dev/extension-build.cjs`) checks the package and writes `build/extension/ghostmaxxing-research-<version>.zip` for the two stores. `README.md` explains use, development and release. `STORE.md` has the store texts and the notes for the reviewers.

The site installer does not copy this folder to the web server.
