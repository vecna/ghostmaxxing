# scripts-dev/false-positives/controls

Patterns that check a measurement with several recognition models. They have the Ghostyle format, but they are not in the gallery and not in `ghostyles.json`. `false-positives.cjs measure --ghostyles all,controls` paints them after the Ghostyles.

- `control-opaque-patch.json`: one opaque black ellipse on the centre of the face, 70% of the width and of the height of the face oval on the UV map. Each model must have much worse results with it. If a model does not, the measurement has an error.
- `control-random-bands-1.json`, `control-random-bands-2.json`: the recipe `three-bands-opaque` of the Ghostyle Fuzzer with seeds 1 and 2.
- `control-random-lines-1.json`, `control-random-lines-2.json`: the recipe `six-thin-lines` with seeds 1 and 2.

The random patterns have the recipes of the three `fuzz-*` Ghostyles, thus the same area of paint. The seeds were fixed before the measurement, and nothing selected the patterns. A Ghostyle of the Ghostyle Fuzzer is better than any paint only if its result is better than the results of these four. To make them again: `ghostyle-fuzz.cjs atlas --video tests/fixtures/my-moving-face.mp4`, then `trial --recipe <recipe> --seed 1 --trials 2 --paired`.
