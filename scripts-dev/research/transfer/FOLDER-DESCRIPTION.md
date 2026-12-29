# scripts-dev/research/transfer

The research on the transfer of a pattern from one recognition model to another one. It answers one question: how much paint is necessary, and where, for an effect on models that are not face-api? The report with the method, the numbers and the limits is `tutorials/research-transfer.md`.

The scripts are for a maintainer. The tools and the site do not use them. The paint is digital and the faces are the 98 generated faces of the research on false positives (`../gstmxx-backend/storage/research/false-positives/v0.1`).

**The numbers of the report come from the test group only.** `protocol.json` has two fixed groups of 49 identities. The search reads the search group. Do not change the seed, the groups or the recipes after a measurement: the results are then not comparable, and the test group is no more a test.

Files:

- `transfer.mjs`: the command. Run it without a command for the list. The order is `split`, `area`, `passes`, `search`, `rerank`, `cross`, `thresholds`, `candidates`, `test`, `painted`, `analyse`, `figure`. Each command saves each measurement at once in `scratch/research-transfer/`, which Git ignores, and a command that stops can start again.
- `transfer-core.mjs`: pure functions, with no browser and no model. The two groups, the area of the cells in cm², the random pattern of a seed, the guided search, the score of the search, the interval that resamples identities, the threshold for a false match rate. Unit tests: `tests/unit/research-transfer.test.js`.
- `harness.html`, `harness.js`: the page that Playwright drives. It paints a pattern with the renderer of the tools (`lab-js/ghostyle3d-uv-renderer.js`) and measures it with face-api or with an ONNX engine of `scripts-dev/recognition-models/`. No image and no template leaves the page.
- `protocol.json`: the seed, the two groups, the images of each step, the grid, the two colours, the engines of the search, and the rule that says when a pattern has an effect.
- `area-map.json`: the area of each triangle of the face mesh on a frontal face, in cm². `transfer.mjs area` writes it from the frontal images of the search group.
- `calibration.json`: the false match rate of each engine on the clean images of the search group, and the threshold of `buffalo-l`. `transfer.mjs thresholds` writes it.
- `recipes/`: one recipe for each search. `random-<area>.json` paints random patches on the whole face, `centre-<area>.json` only in the centre, and `guided-<area>.json` is the guided search. The area is 60, 90 or 120 cm². Each recipe has 60 evaluations. These recipes are not recipes of the Ghostyle Fuzzer: the fuzzer searches on one video, and this research on a face set.
- `candidates/`: the selected pattern of each area, as a Ghostyle file. There are three, and they are not in the gallery: `ghostyles.json` does not list them.
- `results/summary.json`: the numbers of the report. `transfer.mjs analyse` writes it from the measurements. `main`, `matrix`, `comparisons` and `againstReferences` are from the test group. `pools` is from the search group.
- `results/candidates.svg`: the three candidates on the map of the face, with no face. `transfer.mjs figure` writes it. The same command writes painted images of one generated face to `scratch/research-transfer/figure/`: do not add them to the repository.

The engine `buffalo-l` is the larger package of InsightFace. It measures the test group only, and no search uses it. Its two files are not in this folder, not in the repository and not in the Docker image, and no script downloads them: the licence permits non-commercial research only. Give their folder with `--models-dir`. The command checks the SHA-256 of each file.

A pattern here is one state for each cell of a grid on the UV map of the face: no paint, dark or light. The painted area is in cm² on a frontal picture, with the scale of the Ghostyle Fuzzer: the diameter of the iris is 1.17 cm.

On a computer with no GPU, face-api runs on WebGL in software and takes most of the time: about 0.6 seconds for each painted image. The page does the two passes of face-api in one run of the detector, and `transfer.mjs passes` checks that the result is the same.
