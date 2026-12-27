# scripts-dev/ghostyle-fuzz

Support files of `scripts-dev/ghostyle-fuzz.cjs`, the random-trial search for
Ghostyles over the head poses of one video. User documentation:
`/docs/guides/localfuzzer.html` and `/docs/guides/localfuzzer-report.html`.

- `fuzz-core.mjs` — pure helpers shared by the browser and Node, no DOM and no
  models: seeded RNG, CIELAB and CIEDE2000, the xterm-256 palette pool and
  contrast palette, polygon geometry, MediaPipe landmark sets, pose from the
  transformation matrix, iris scale, anchor-to-UV baking, trial drawing,
  distances, scores, Pareto front, recipe validation and the generated JSON
  Ghostyle (the fragments of the strokes as mesh points with offsets) with its
  id (`fuzz-<recipe>-<options>-<seed>`). Unit tests: `tests/unit/ghostyle-fuzz-core.test.js`.
- `makeup-core.mjs` — pure helpers of the makeup recipes: the elements of usual
  makeup on the mesh (eyeshadow, eyeliner, brows, contour, blush, lipstick),
  their everyday colours, the kit that a seed draws, the shapes of a plan and
  the makeup intensity. Unit tests: `tests/unit/ghostyle-fuzz-makeup.test.js`.
- `harness.html`, `harness.js` — the page Playwright drives. No lab UI and no
  render loop; it exposes `window.fuzz` (scan, analyse, skin swatch, load
  atlas, control, design makeup, run trial, materialise, load model, measure pattern) and uses the lab's vendored face-api,
  MediaPipe and `ghostyle3d-uv-renderer.js`.
- `report.cjs` — builds `report.html` with local media links from the atlas,
  `trials.ndjson` (face-api) and `models.ndjson` (all catalogue measurements and other model results).
- `report-view.js` and `report.css` — embedded browser code and styles for the shared video timeline, samples, ranking, model selector, pattern details, comparisons and print view.
- `recipes/` — recipes. `three-bands.json`: three 5 × 2 cm bands at 80 %
  opacity, four colours of maximum luminance contrast with the skin;
  `four-lines.json`: four 6 × 1 cm lines at 90 %. The others vary one thing at
  a time around three-bands: shape at equal painted area (`one-long-band`,
  `six-thin-lines`, `ten-hairlines`, `two-patches`), opacity and colour
  (`three-bands-opaque`, `-any-colour`, `-perceptual`, `-white`, `-black`),
  placement (`three-bands-no-overlap`, `nose-bands`, `eye-bands`,
  `no-eyes-bands`, `forehead-cheeks-lines`).
  `circles-four.json` (two disks and two rings), `circles-three.json` (two disks
  and one ring) and `circles-two.json` (one of each) fix the mix. The original
  `circles.json` samples the mix for older jobs. All use the same palette as
  `three-bands-opaque.json`. The outer diameters range from 2 to 5.5 cm.
  `natural-makeup.json`, `natural-makeup-heatmap.json` and
  `natural-makeup-random.json` have the shape `makeup`: see the next section.
- `run-samples.sh` — builds the atlases of several videos under one root and
  runs a small matrix of recipes and options on each with paired seeds, then
  `report` and `compare`; packs the logs for sharing.

## Makeup recipes

The recipes with the shape `makeup` follow [Guetta and others](https://arxiv.org/abs/2109.06467).
They add usual makeup step by step on the anchor. `search` tells how to choose a
step: `greedy` measures each possible step with face-api and keeps the best one,
`heatmap` takes the element where the gradient of face-api is strongest, as in
the article, and `random` is the control. The search stops at the first
non-match of face-api, or after `steps` steps. The control does not stop, but
its steps can be weaker ones: each design has its `intensity`, compare it too.

The seed draws the colours, and the order of the control. It does not give the
pattern: the search needs a model. `trial` writes each makeup to `makeup.ndjson`
beside the atlas. The other models then measure the same makeup, and a new atlas
starts a new search. Two things are different from the article: the paint is
drawn by the program and not by a person, and the greedy search is not in the
article. The other person that the loss of the heatmap needs is a generated
face: `other-faces.json` has ten face-api descriptors of
`tests/fixtures/synthetic-faces/`, and the seed selects one.

## Other recognition models

The other recognition models are in `scripts-dev/recognition-models/`.
`ghostyle-fuzz.cjs trial --engine <id>` measures the random patterns of a recipe
with one of them: a seed is the same pattern as with face-api. It writes the
best ones for this model to `runs/<recipe-id>-<seed>-<id>/`. `ghostyle-fuzz.cjs
models` measures patterns that exist: the trials of face-api, or Ghostyles of
the gallery. The two commands write `models.ndjson` beside the atlas. Each model
has its own threshold and its own clean templates, which stay in the browser
page. The report then has one table for each model.

Outputs go to `scratch/fuzz/<video-stem>/` by default, which git ignores.
