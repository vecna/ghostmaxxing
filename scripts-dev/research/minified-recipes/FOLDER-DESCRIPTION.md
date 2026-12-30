# scripts-dev/research/minified-recipes

Can a recipe of the Ghostyle Fuzzer have the same effect with less paint? This folder has the measurement behind `scripts-dev/ghostyle-fuzz/recipes/three-bands-minified.json` and `lines-minified.json`. It starts from two results of `tutorials/research-least-makeup.md`: the painted area is important, and the paint must be opaque. The tools and the site do not use this folder.

**A minified recipe paints about one third less than its file, with an effect that is not lower with each of the three models. It does not stop the models that the original does not stop: YuNet with SFace and SCRFD with ArcFace recognise almost each image, with the originals and with the minified recipes.**

## Results

40 generated faces, two random patterns on each face, three poses (front, left, down): 80 patterns and 240 images for each recipe and model. The effect is the distance from the clean frontal image divided by the threshold of the model, with 1 as the highest value. An image with no face found is 1. Without paint, the mean effect is 0.43 with face-api and 0.44 with the other two models. The difference is minified minus original, with the 95% interval.

| Recipe | Area | Model | Effect | Difference | Images not recognised |
|---|---:|---|---:|---:|---:|
| `three-bands-minified` | 14.2% to 9.1% | face-api | 0.734 to 0.759 | +0.025 (0.007 to 0.044) | 21 to 40 |
| | | YuNet + SFace | 0.665 to 0.659 | -0.005 (-0.016 to 0.005) | 1 to 1 |
| | | SCRFD + ArcFace | 0.654 to 0.651 | -0.003 (-0.009 to 0.003) | 0 to 0 |
| `lines-minified` | 14.0% to 9.5% | face-api | 0.814 to 0.826 | +0.012 (-0.011 to 0.035) | 40 to 52 |
| | | YuNet + SFace | 0.719 to 0.728 | +0.009 (-0.004 to 0.022) | 2 to 7 |
| | | SCRFD + ArcFace | 0.712 to 0.718 | +0.006 (-0.006 to 0.018) | 1 to 1 |

- **There is no `circles-minified`.** With circles of 3 cm at most, the effect decreased with each of the three models. With circles of 4 cm at most, the interval with face-api was too wide (-0.025 to 0.029) for the rule. `circles` is already opaque, thus there was no opacity to add.
- **There are no minified recipes for `natural-makeup`.** Their only number is `steps`, the limit of the search. A lower limit gives the first part of the same makeup.
- **Compare with the correct original.** The files `three-bands.json` and `lines.json` have 80% opacity, but the rows `bands` and `lines` of the Fuzzer table use them at 100%. Part of the advantage comes from the opacity. On the 20 faces of the selection, `three-bands-minified` had less effect than the opaque original with YuNet and SFace (-0.016, -0.028 to -0.005) and with SCRFD and ArcFace (-0.020, -0.034 to -0.005). For `lines-minified` the differences were -0.012 (-0.026 to 0.003) and -0.015 (-0.029 to 0.000). The confirmation did not measure the opaque originals.

## Method

1. A seed divided the faces: 20 for the selection, 40 for the confirmation, no face in the two groups.
2. The selection measured the three originals and 36 candidates: thinner, shorter or longer lines, fewer lines, smaller circles, no overlap, only some zones of the face.
3. Two rules chose two candidates for each recipe. `design.json` has the rules. The "light" rule was added after the selection, because the first rule removed 4% to 18% of the area only. No face of the confirmation was measured before.
4. The confirmation measured the originals and the chosen candidates. A candidate is confirmed if, for each model, the lower limit of the interval is above -0.02. The light candidate has precedence.

**Limits:** digital paint, generated faces, three poses. The Fuzzer measures the poses of a video of one person: measure the recipes there too. The margin of 0.02 is a choice, and a loss below it is possible. The intervals are not corrected for the number of comparisons.

## Commands

From the root of the repository, with the face set in the backend checkout beside it. The ONNX models need `node scripts-dev/recognition-models/setup.mjs <engine>`, one time. A run that stopped continues with the same command.

```bash
node scripts-dev/research/minified-recipes/minified-recipes.mjs select --engine face-api
node scripts-dev/research/minified-recipes/minified-recipes.mjs choose
node scripts-dev/research/minified-recipes/minified-recipes.mjs confirm --engine face-api
node scripts-dev/research/minified-recipes/minified-recipes.mjs analyse
```

Do `select` and `confirm` for `yunet-sface` and `scrfd-arcface` too. `--output <folder>` makes a new measurement in another folder.

## Files

- `design.json`: the faces, the candidates, the rules and the margin.
- `minified-recipes.mjs`: the commands and the measurement files.
- `core.mjs`: pure functions. The effect, the comparison face by face, the two rules and the confirmation. It uses the random order of `../least-makeup/core.mjs`.
- `harness.html`, `harness.js`: the page in a headless Chromium. It draws a pattern with the functions of the Ghostyle Fuzzer on the frontal image and measures it. The descriptors stay in the memory of the page.
- `results/`: `select.<engine>.ndjson` and `confirm.<engine>.ndjson` have one line for each pattern, `choice.json` the chosen candidates, `results.json` the statistics. No file has a descriptor.

Unit tests: `tests/unit/research-minified-recipes.test.js`.
