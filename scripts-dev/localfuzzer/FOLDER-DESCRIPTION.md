# scripts-dev/localfuzzer

The local fuzzer web service: `npm run localfuzzer` serves a page on
http://127.0.0.1:11111 that wraps `scripts-dev/ghostyle-fuzz.cjs` (upload a
video, select the experiments in the table of recipes and models, queue, watch,
download the Ghostyles). It is what the Docker image runs (`Dockerfile`,
`docker/`). User documentation: `/docs/guides/localfuzzer.html` and
`/docs/guides/localfuzzer-report.html`; image maintainer notes:
`docs-src/en/maintain-ghostyle-fuzzer.body.html`.

- `server.cjs` — zero-dependency HTTP server: uploads (checked with ffprobe),
  the job queue (one job at a time, resumed after a restart), the fuzzer as a
  child process, progress from its log lines, cancel/resume/delete, report rebuilds from saved measurements, video byte ranges, downloads,
  compare, the Host and header guards.
- `jobs-core.cjs` — pure helpers: presets, the rows of the table, plan
  validation (the CLI's own incompatibilities), plan → command lines (one for
  each recipe with each model), progress parsing, time of each square and of
  the job. The existing-ghostyles row measures a shared catalogue snapshot.
  Unit tests: `tests/unit/localfuzzer-core.test.js`.
- `model-files.cjs` — which recognition models can run now, and the download of
  the files of the others after a click on the page. Unit tests:
  `tests/unit/localfuzzer-models.test.js`.
- `feedback-core.cjs` — the explicit allow-list for public experiment submissions;
  it builds a package without video, frames, descriptors, skin measurements,
  local paths, file names, labels, logs, or generated source.
- `face-set-core.cjs` — the second invitation: a face set for the research on
  false positives. Pure helpers: which poses of the atlas to send (9 at most,
  the frontal one first), the square cut around the face, the manifest (file
  names and head angles only), the check of the consent text of the backend,
  the receipt without its delete token. Unit tests:
  `tests/unit/localfuzzer-face-set.test.js`. `server.cjs` cuts the pictures
  with ffmpeg and sends them to the backend (`POST /api/face-sets`); the page
  never talks to the backend for this. The rules of the backend are in
  `gstmxx-backend`, `tutorials/face-sets.md`.
- `public/` — the page: `index.html`, `style.css`, `app.js` (plain DOM, no
  framework; it publishes after explicit consent and checks research use when
  requested; it sends face pictures only after the person sees them and agrees
  to the consent text of the backend). Browser tests with a mocked server:
  `tests/e2e/research.spec.js`, `tests/e2e/localfuzzer-face-set.spec.js`,
  `tests/e2e/localfuzzer-table.spec.js`.

Data goes to `$LOCALFUZZER_DATA` (default `scratch/localfuzzer/`, `/data` in
the image); one folder per job. `<job>/face-set/` has the cut pictures and
`receipt.json`. The receipt has the delete token of the face set on the
backend: it is the only way to delete those pictures there, the server does
not give this file to the page, and a job with such a receipt is not deleted
without a second confirmation.
