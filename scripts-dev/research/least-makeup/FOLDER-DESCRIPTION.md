# scripts-dev/research/least-makeup

The experiment "Least makeup" of `tutorials/research-to-be-done.md`: how much paint can a person remove from a Ghostyle before a model recognises the face again? The report is `tutorials/research-least-makeup.md`. The tools and the site do not use this folder.

Commands, from the root of the repository. The face set is in the backend checkout beside this repository (`--dataset <folder>` for another place). The ONNX models need `node scripts-dev/recognition-models/setup.mjs <engine>`, one time.

```bash
node scripts-dev/research/least-makeup/least-makeup.mjs screen
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine face-api
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine yunet-sface
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine scrfd-arcface
node scripts-dev/research/least-makeup/least-makeup.mjs analyse
node scripts-dev/research/least-makeup/least-makeup.mjs patterns
node scripts-dev/research/least-makeup/least-makeup.mjs figure
```

`screen` and `measure` write each measured pattern on the disk immediately. If a run stops, the same command continues it. `--output <folder>` writes to another folder. `analyse` and `patterns` read the files and use no model.

- `design.json`: the faces, the poses, the rule of success, the parts of each Ghostyle, the random orders and the steps of size and opacity. A change of the faces, the poses, the rule or the parts makes a new measurement necessary: the script refuses a file that has another design.
- `least-makeup.mjs`: the commands, the measurement files and the searches of one face.
- `core.mjs`: pure functions. The reduced patterns, the rule of success, the guided removal, the removal in a given order, and the steps of size and opacity.
- `analysis.mjs`: pure functions. The statistics for each model, with intervals from a bootstrap over the faces.
- `patterns.mjs`: writes `patterns/`.
- `figure.mjs`: writes `figures/least-patterns.webp`.
- `browser.mjs`, `harness.html`, `harness.js`: the page in a headless Chromium. It paints a pattern with the renderer of the lab, measures it with the engines of `scripts-dev/recognition-models/` or with face-api, and calculates the painted area and the contrast. The descriptors stay in the memory of the page.
- `results/`: `screen.<engine>.ndjson` and `measurements.<engine>.ndjson` have one line for each pattern on one face, with the three poses. The first line has the conditions. `results.json` has the statistics and the steps of each face. No file has a descriptor. The faces are generated.
- `patterns/`: for each Ghostyle and model, the least pattern of the largest number of faces, as a Ghostyle file. They are not in the gallery and not in `ghostyles.json`.

Unit tests: `tests/unit/research-least-makeup.test.js`. They use an invented model and need no model file.
