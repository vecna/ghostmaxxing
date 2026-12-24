# Research to do

Publish measurements before quoting estimates on the homepage.

## Head turn

**Estimate to test:** "a head turn alone moves the reading by about 0.15".

**Status:** not measured. The value is an estimate from use of the tools.

**Experiment:**

1. Use the Makeup Inspector with a clean face. Set the baseline with the face to the front.
2. Turn the head to the left and to the right in steps of about 10 degrees, to 40 degrees. Do the same up and down.
3. For each step, record the distance from the baseline. The inspector does not use frames that are far from the baseline pose, thus use the Ghostyle Fuzzer atlas for the same video and read the distance between the clean imprints.
4. Repeat with five persons or more, with different skin tones, and with two cameras.

**Report:** the distance for each angle, with the median and the range. Give the camera, the light and the model version.

**Question to answer:** how much of a change after makeup can come from pose alone?

## Skin tone

**Statement on the homepage (card 5):** skin tone is one possible cause when a Ghostyle that works on one face fails on another.

**Status:** not measured. The homepage shows one reading on one synthetic face.

**Experiment:**

1. Select faces with different skin tones. Use synthetic faces with the "AI Gen" badge, or persons who give consent.
2. Use the same Ghostyles on all faces, with the same pose, light and camera. `scripts-dev/lab-capture.cjs render` and `measure` give the same frame for each face.
3. For each face and Ghostyle, record: face found or not, and the distance.
4. Change only the colours of the Ghostyle and measure again. This separates the effect of the colours from the effect of the shapes.

**Report:** one table with a row for each face and a column for each Ghostyle. Give the contrast between the skin and the colours of the Ghostyle.

**Question to answer:** does the contrast between the skin and the paint change the result, when the shapes are the same?

**Known research:** the detector and the descriptor of face recognition models do not work the same for all skin tones. See [How the Makeup Inspector measures](/docs/develop/makeup-inspector.html#demographic-differentials).

## False positives in a gallery

**Statement to test:** a face at a distance of about 0.5 from its saved face is, in a large gallery, nearer to a different person.

**Status:** the method page has the results of the generated faces (face set version 0.1), the description of how a volunteer gives pictures of the face, and a section for the results of real persons that is empty until 10 persons or more took part. Version 0.1 was done with generated faces only. The method, the numbers and the limits are in `/research-false-positives.html`. The page is not in the menu and not in the sitemap. The face set and the results are in the backend repository: `gstmxx-backend`, `storage/research/false-positives/v0.1/`. The backend serves the pictures of the page at `/api/research/false-positives/v0.1/`. Do not put a number of version 0.1 on another public page: the generated faces are more alike than real faces.

**Experiment to do:**

1. Make a face set of real persons who give consent: 20 persons or more, one frontal image and up to eight other head poses for each person. Volunteers send the pictures from the Local Fuzzer to the backend (`POST /api/face-sets`). The backend keeps them private. `tutorials/face-sets.md` in the backend repository gives the rules and the format. The Local Fuzzer has this function: after a job, it shows the pictures and sends them only with consent (`scripts-dev/localfuzzer/face-set-core.cjs`).
2. On the backend, run `npm run export:face-sets -- --name v0.2`. Then run `node scripts-dev/false-positives.cjs measure --dataset <export folder>` and `analyse --dataset <export folder>`. The script reads the export (format 2: measured angles, 1 to 9 pictures for each person). Publish numbers from `results.public.json` only. Copy `results.public.json` to `data/false-positives/results.public.json` and run `node scripts-dev/false-positives.cjs page`: the method page then shows the numbers of the real persons beside the generated faces.
3. For a larger gallery, add the descriptors of other faces as templates only. Give the results with and without them.
4. Paint the best Ghostyle on five persons or more with real makeup and measure again. This gives the difference between the digital paint and the real paint.

**Report:** the false match rate for each threshold, the four results of the search with and without a Ghostyle, the rank of the true identity, and the false match rate between two persons with the same Ghostyle.

**Questions to answer:** does a Ghostyle make false positives or missed persons? Are two persons with the same Ghostyle matched with each other?

## Necessary improvement: no descriptors of real persons on the disk

**Rule to obtain:** the research on false positives keeps the pictures that a volunteer sent, and nothing else that identifies the face.

**Status:** not done. No tool sends a face descriptor to the backend. A volunteer sends 9 pictures at most, with consent. Then a developer runs `false-positives.cjs measure` on the export, and the script calculates a descriptor for each picture, clean and with each Ghostyle. It writes them in `measurements.json`, or in `measurements.<engine>.json` for another model. A descriptor is biometric data. `analyse` reads that file and writes `results.json`, which has a row for each person. The backend deletes these files when a person deletes a face set, but only in the export folder on the server.

**Why the file exists:** to calculate the descriptors takes hours and to calculate the statistics takes seconds. With the file, a developer can change the statistics and run only `analyse` again.

**Change to make:**

1. For real persons, `measure` and `analyse` become one command. The descriptors stay in memory, and the memory is released at the end.
2. The command writes `results.public.json` only: sums and rates, no person. Below 10 persons it writes no file and shows the numbers in the terminal.
3. Synthetic face sets keep `measurements.json` and `results.json`, because they have no person.
4. Remove `ENGINES_FOR_REAL_PERSONS` from the script: with no private file, each model can measure real persons. Keep the deletion rule of the backend (`isDerivedPrivate`) for the exports that are already there.

**Cost:** a change in the statistics for real persons makes a new measurement necessary.

## Transfer to other models

**Statement on the homepage:** a pattern that works on your face is a guide for real makeup against face recognition.

**Status:** measured on the synthetic face set 0.1 only, on 24 December 2026: 98 generated faces, 784 searches for each row. Not measured with real persons or with real makeup. The tools measure one recognition model, face-api. `scripts-dev/false-positives.cjs --engine` measures two others: YuNet with SFace, and SCRFD with ArcFace. They are small and open: they do not represent a commercial system. Do not put these numbers on a public page: the generated faces are more alike than real faces.

All the numbers are percentages. "Painted" is the painted part of the face oval, the median of the 98 frontal images. "Found" is a face found; for face-api, the standard detection and then the two detections together. "First" is a search where the nearest of the 98 templates is the same person. "Match" is a distance at or below the calibrated threshold: 0.472 for face-api, 0.967 for SFace, 1.093 for ArcFace. Each threshold gives 1 false match in 1000 comparisons between the clean faces of this face set.

| Pattern | Painted | face-api found | first | match | SFace found | first | match | ArcFace found | first | match |
|---|---|---|---|---|---|---|---|---|---|---|
| clean face |  | 100.0 / 100.0 | 96.6 | 81.5 | 100.0 | 99.7 | 92.5 | 100.0 | 99.9 | 99.0 |
| `fuzz-three-bands-opaque-1044` | 18 | 7.9 / 40.9 | 0.3 | 0.0 | 100.0 | 98.0 | 62.0 | 100.0 | 99.5 | 84.6 |
| `fuzz-six-thin-lines-1068` | 16 | 3.7 / 46.7 | 4.2 | 0.9 | 100.0 | 96.3 | 59.7 | 100.0 | 99.4 | 81.0 |
| `fuzz-six-thin-lines-1058` | 13 | 39.7 / 88.5 | 62.8 | 17.9 | 100.0 | 97.6 | 59.6 | 100.0 | 99.1 | 82.4 |
| `little-mouse` | 30 | 54.7 / 93.2 | 20.7 | 0.1 | 100.0 | 82.4 | 6.4 | 100.0 | 90.2 | 11.7 |
| `dazzle-split-lines` | 38 | 1.0 / 32.8 | 0.3 | 0.0 | 77.4 | 37.5 | 0.3 | 99.9 | 94.4 | 6.3 |
| `dazzle-broken-bridge` | 54 | 0.3 / 18.6 | 0.5 | 0.0 | 67.1 | 7.7 | 0.0 | 96.7 | 73.9 | 1.4 |
| `tiger` | 73 | 34.9 / 91.8 | 3.6 | 0.0 | 88.1 | 20.5 | 0.0 | 100.0 | 31.5 | 0.0 |
| `panda` | 85 | 15.3 / 78.1 | 1.8 | 0.0 | 97.8 | 36.0 | 0.0 | 100.0 | 29.6 | 0.0 |
| `dazzle-false-jaw` | 97 | 0.8 / 31.8 | 0.0 | 0.0 | 32.4 | 7.5 | 0.0 | 98.2 | 25.9 | 0.0 |
| `control-random-bands-1` | 13 | 5.6 / 35.1 | 11.6 | 1.7 | 100.0 | 96.2 | 43.8 | 100.0 | 99.1 | 77.2 |
| `control-random-bands-2` | 14 | 90.8 / 99.7 | 74.0 | 16.1 | 100.0 | 97.3 | 49.6 | 100.0 | 99.1 | 77.8 |
| `control-random-lines-1` | 14 | 34.3 / 82.3 | 48.6 | 13.1 | 100.0 | 94.6 | 35.5 | 100.0 | 99.7 | 76.0 |
| `control-random-lines-2` | 15 | 93.0 / 99.7 | 66.3 | 14.4 | 100.0 | 96.2 | 41.2 | 100.0 | 99.0 | 73.7 |
| `control-opaque-patch` | 64 | 1.0 / 26.1 | 0.6 | 0.0 | 53.2 | 8.3 | 0.0 | 99.1 | 65.3 | 0.0 |

What the measurement shows:

- The control works. With the opaque patch no model has a match, thus the two other models can fail too.
- The three Ghostyles of the Ghostyle Fuzzer have a small effect on the two other models. The four random patterns with the same recipes have a larger effect on SFace and on ArcFace. The search with face-api only did not give patterns that are better than random paint for these models. Four random patterns are few: this does not show that random paint is better.
- With face-api, `fuzz-six-thin-lines-1058` is not better than the random patterns on this face set.
- The Ghostyles that paint 38% of the face or more have a match in 6.3% of the searches or less, on each model. The opaque patch has the same result, thus this measurement does not separate the effect of the shapes from the effect of the area. `little-mouse` paints 30% of the face and has a match in 0.1%, 6.4% and 11.7% of the searches.
- No match is not the end of a search. For ArcFace, the nearest template with `dazzle-split-lines` is the same person in 94.4% of the searches, and with the opaque patch in 65.3%.
- The threshold decides much. At the threshold that OpenCV Zoo publishes for SFace (1.128, with 5.6% false matches on this face set), the three Ghostyles of the Ghostyle Fuzzer have a match in 95.8% to 98.3% of the searches, and `little-mouse` in 73.6%.

**To do it again:** work in a copy of the face set folder, because the method page uses `results.json` of version 0.1.

1. Download the models: `node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface`. Read the licences that the command shows.
2. For each engine, run `measure --ghostyles all,controls` and `analyse`. The controls are in `scripts-dev/false-positives/controls/`.
3. Compare the models with `calibration` in the results, not with their distances.

**Experiment to do:**

1. Measure the best patterns of a Ghostyle Fuzzer run with the two other models. This tells if a run already has a pattern that has an effect on the three models.
2. Measure more random patterns, 20 or more for each recipe.
3. Do the measurement again with real persons, when 10 or more gave their pictures and the backend on line deletes the files of each engine.

**Questions to answer:** does a search with three models give a small pattern that has an effect on each of them? How much of the effect comes from the painted area alone?

## Least makeup

**Statement on the homepage (first screen):** the aim is the least invasive makeup that works for each person.

**Status:** not measured. The homepage shows two patterns on one synthetic face: paint on 55% of the face with a match, and paint on 41% of the face with no face found. The two patterns also have different colours, thus this pair does not separate the effect of the area from the effect of the colours.

**Experiment:**

1. Start from a pattern that stops detection or gives a non-match on one face.
2. Remove one shape, or make one shape smaller. Keep the colours, the pose, the light and the camera.
3. Measure again. Record the painted part of the face, face found or not, and the distance.
4. Repeat until the model matches the face again. The step before it is the least makeup for this face and this model.

The Ghostyle Fuzzer gives `coverage`, the part of the face oval that has paint on it. Use it as the painted part.

**Report:** for each face, the painted part of the first pattern and of the least pattern, with the result of each step.

**Questions to answer:** how much paint can a person remove before the result changes? Which is the better measure of "invasive": the painted area, or the contrast between the paint and the skin?

## Other approach

Ran list available fuzz recipes
Analyzed jobs-core.cjs:L1-250
Analyzed research-to-be-done.md:L1-39
Analyzed four-lines.json:L1-9
Analyzed ten-hairlines.json:L1-15
Analyzed two-patches.json:L1-15
Analyzed three-bands-perceptual.json:L1-15
Analyzed forehead-cheeks-lines.json:L1-20
Analyzed six-thin-lines.json:L1-15
Analyzed index.html:L1-104
Analyzed three-bands-opaque.json:L1-15
Analyzed three-bands-any-colour.json:L1-15
Analyzed one-long-band.json:L1-15
Ran check options exposed in localfuzzer UI app.js

In the `deep` run on `my-moving-face.mp4`, splitting the `30 cm²` painted area into thinner strokes raised the mean escape rate from `13.1%` ([one-long-band.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/one-long-band.json)) to `18.9%` (`bands-palette`) and `33.5%` ([six-thin-lines.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/six-thin-lines.json)), while raising opacity from `0.8` to `1.0` ([three-bands-opaque.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/three-bands-opaque.json)) improved `three-bands` by `+12.33` percentage points with `71` wins and `0` losses across paired seeds. Four bundled `30 cm²` recipes were not in the `deep` matrix and let you test both ends of this stroke-count curve on the same video: [two-patches.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/two-patches.json) (`2 × 5 × 3 cm`, opacity `0.8`), [four-lines.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/four-lines.json) (`4 × 6 × 1 cm`, opacity `0.9`), [ten-hairlines.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/ten-hairlines.json) (`10 × 3 × 1 cm`, opacity `0.8`), and [forehead-cheeks-lines.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/forehead-cheeks-lines.json) (`5 × 6 × 1 cm`, opacity `0.9`, `zones: ["forehead", "nose-cheeks"]`, `overlap: false`). Because `six-thin-lines` had the highest mean escape (`33.5%`) and `bands-nose` (`zones: ["nose-cheeks"]`, `noOverlap: true`) yielded the highest worst-case `dAtlas` (`0.6152`) and two of the three `100%` escape trials, you can test combining those conditions by applying `zones: ["nose-cheeks"]` and `noOverlap: true` to [six-thin-lines.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/six-thin-lines.json), and by using the `custom recipe (JSON)` option in [app.js](ghostmaxxing/scripts-dev/localfuzzer/public/app.js#L196) to test `opacity: 1.0` on `six-thin-lines` or `ten-hairlines`.

The `deep` run also showed two different escape mechanisms by face zone: `bands-eyes` produced the highest face-loss rate (`22.5%` lost vs `4.3%` descriptor escape), whereas `bands-nose` produced the highest descriptor escape (`12.5%`, or `14.0%` when detected). Using the existing `zones` and `noOverlap` cell options on the same video, you can test combined and single zones that were skipped, such as `eyes` + `nose-cheeks` (`--zones eyes,nose-cheeks --no-overlap`) or `forehead` and `mouth-chin` alone, to see whether pairing eye-loss placement with nose-cheek identity shift raises escape rates on the hardest frontal imprints (`#13` at `8.6%` escape and `#12` at `11.2%`). For colour selection, you can test [three-bands-perceptual.json](ghostmaxxing/scripts-dev/ghostyle-fuzz/recipes/three-bands-perceptual.json), which switches `palette.contrast` from `"luminance"` to `"perceptual"` against your skin swatch (`L* 63.43, a* 20.02, b* 15.45`), and extend the random search beyond seeds `1000–1099` on only the strongest recipes (`six-thin-lines`, `bands-nose`, `bands-opaque`) by increasing `trials` (for example `500` or `1,000` with a new `seed`) while enabling pruning (`prune: true`, `pruneSubset: 12`, `pruneMargin: 0.15`) to keep runtime low while searching for `worstCase` values above `0.60`.

Finally, the `deep` atlas used `bin: 10` (`10°` yaw × pitch cells) and `sampleFps: 15`, which reduced `953` frames (`29.98 fps`) to `15` imprints (`yaw -20.07°` to `+15.05°`, `pitch -24.78°` to `+8.90°`) and selected anchor `#14` (`23.02 s`, `26.391 px/cm`), where frontal behaviour differed sharply from imprint `#13` (`21.42 s`, `23.760 px/cm`, `8.6%` escape vs `28.7%` at `#14`). Using the existing `atlas` options in [jobs-core.cjs](ghostmaxxing/scripts-dev/localfuzzer/jobs-core.cjs#L114-L121), you can rerun the same video with finer pose sampling (`bin: 5`, `sampleFps: 30`, `candidates: 5` or `10`, `maxImprints: 120`) to test whether the `100%` escape designs (`bands-nose` seeds `1063` and `1089`, `six-thin-lines` seed `1058`) still reach `0.60` on intermediate head angles that `10°` bins omitted. You can also set `anchorWindow` (for example `20-22` to pin the anchor near `#13` instead of `#14`) on the same cells to measure how much anchor sharpness, scale (`pxPerCm`), and landmark fit affect UV stroke placement and escape scores on the same face.

## Ghostyle Transfer on photos of persons

**Statement in the guide:** Ghostyle Transfer was checked on synthetic faces only.

**Status:** not measured on photos of persons. On the 10 synthetic pairs of `tests/fixtures/synthetic-faces/`, the tool was checked by eye, with the photos as they are and after a change of rotation (6 degrees), size, exposure, white balance and noise.

**Experiment:**

1. Ask persons who give consent for a clean photo and a painted photo. Do not ask for the same room or the same phone.
2. For each pair, draw by hand the painted areas on the painted photo. This is the reference.
3. Run Ghostyle Transfer at the default sensitivity. Record the share of the reference that the Ghostyle covers, and the share of the Ghostyle that is outside the reference.
4. Record the number of colours that a person must remove, and the sensitivity that gives the best result.

**Report:** the two shares for each pair, with the light, the camera and the skin tone. Give the pairs where the tool found no face in the painted photo.

**Question to answer:** how different can the two photos be before the Ghostyle needs manual work?

## The approximate detection: its score threshold and its check

**Statement in the guide:** if the standard detection finds no face, a tool tries again with a score threshold of 0.1 (`APPROXIMATE_DETECTOR_OPTIONS` in `lab-js/config.js`). The Ghostyle Showroom and Makeup Lab use a face from this second try only when MediaPipe finds a face in the camera image too.

**Status:** the value 0.1 has no measurement behind it. It comes from the first Lab (commit `04d4d5e`). In `measurements.json` of the research on false positives, version 0.1 (882 synthetic images, 3 Ghostyles), 1146 of the 2646 painted images have a face only at the second try. Their detection score has a median of 0.23, and 486 of them have a score from 0.10 to 0.20. Thus the value decides many results. The file has no bounding box: nobody checked that a face found at 0.1 is on the face. Makeup Inspector and Video Analyser do only the standard detection.

**First values, 24 December 2026:** they are too few for an answer. On 34 sample photos of OpenCV and scikit-image without a person, the second try found a face in 4 and MediaPipe in none. On the 23 painted images of `tests/fixtures/synthetic-faces/`, each one after the clean image of the same face, MediaPipe in `VIDEO` mode missed one face, `figure9-080-leopard-cracks.jpeg`. Only the second try found it. On a computer with an Intel HD Graphics GPU, in Firefox, with a still image of 1280 x 720, the median times were 91 ms for the standard detection, 88 ms for the second try and 21 ms for MediaPipe.

**Experiment:**

1. On the synthetic face set, run the detector with score thresholds from 0.05 to 0.5 in steps of 0.05, on the clean images and on the painted images. Keep the bounding box.
2. For each detection below 0.5, compute the overlap between the bounding box and the box of the MediaPipe landmarks. Record the distance to the template of the same identity.
3. Run the detector at each threshold on images without a person: rooms, walls, objects. Count the detections.
4. In a browser, measure the time of the second try on a phone and on a laptop, for the camera of Makeup Lab and Makeup Inspector.

**Report:** for each threshold, the share of painted images with a face, the share of those faces that are on the face (by the overlap), the share that match, and the number of faces found in images without a person. The time of the second try on each device.

**Questions to answer:** which score threshold finds the most faces that are on the face, without faces in an empty image? Which overlap with the MediaPipe landmarks is a good rule to accept a face from the approximate detection? Is the second try fast enough for the tools that read the camera without MediaPipe?

## Ghostyle Projector: alignment on a face

**Statement in the guide:** the error of the projection on the nose and on the sides of the face was not measured.

**Status:** not measured. The prototype was run only with a simulated projector and the test video of the repository. It was not run with a projector.

**Experiment:**

1. Fix the webcam on the projector. Record the distance between the lens of the webcam and the lens of the projector.
2. Calibrate on a flat board at the distance of the face. Record the number of dots and the mean error.
3. Put a face in the light, with **Face contours** on. Take a photo with a second camera.
4. On the photo, measure the distance between each projected contour and the part of the face, at the nose, the lips and the sides of the face, in millimetres.
5. Repeat with the board nearer and farther than the face, and with a larger distance between the two lenses.
6. Record whether MediaPipe loses the face when the projector is on, and the delay between a movement of the head and the movement of the picture.

**Report:** the distances in millimetres for each setup, the projector and webcam models, and the light of the room.

**Question to answer:** is a homography sufficient to follow a Ghostyle with a brush, or does the tool need a correction from the webcam for each part of the face?
