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

**Status:** the method page has the results of the generated faces (face set version 0.1), the description of how a volunteer gives pictures of the face, and a section for the results of real persons that is empty until 10 persons or more took part. Version 0.1 was done with generated faces only. The method, the numbers and the limits are in `/research-false-positives.html`. The page is not in the menu and not in the sitemap. The face set and the results are in the backend repository: `gstmxx-backend`, `storage/research/false-positives/v0.1/`. The backend serves the pictures of the page at `/api/research/false-positives/v0.1/`. Do not put a number of version 0.1 on another public page: the generated faces are more alike than real faces. There is one exception, `/docs/develop/recognition-models.html`, which gives this limit above the table.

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

**Status:** measured on 24 December 2026 with digital paint, on five persons (133 poses) and on the 98 generated faces of version 0.1. The method, the numbers and the limits are in [Ghostyles and other recognition models](/docs/develop/recognition-models.html). The short result: the small patterns that the Ghostyle Fuzzer finds with face-api do not work against YuNet with SFace, or SCRFD with ArcFace. Three Ghostyles that paint 73% of the face or more have an effect on the three models.

**Experiment to do:**

1. Find the smallest painted area that has an effect on the three models. Write recipes for the Ghostyle Fuzzer with 60, 90 and 120 cm² of paint, in the place of 30 cm². Run `trial --no-prune`, then `models --all`. With 30 cm², ArcFace recognised at least 91% of the poses with each of 300 patterns, thus a search has nothing to select.
2. Separate the area from the position and the shape. Measure patterns with the same area on the eyes and brows, on the nose, and on the jaw. The opaque patch paints 64% of the face, and ArcFace recognised 57% of the poses; `panda` paints 85%, and it recognised 13%.
3. Compare with clean images from another day, with another light and another camera. The clean images of the five persons come from the same video as the painted ones: this is the easiest case for a model.
4. Paint `panda` or `tiger` on two persons or more with real makeup and measure with the three models.
5. Do it again with 10 persons or more.

**Report:** for each model, at its own threshold, the poses where the face is found and the poses recognised. Do not compare the distances of two models and do not calculate a mean of the models.

**Question to answer:** how much paint is necessary, and where, for an effect on models that are not face-api?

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
