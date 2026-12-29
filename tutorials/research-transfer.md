# Research transfer

**With blocks of opaque dark and light paint, the smallest tested area with an effect on four recognition models was 120 cm², about three quarters of the front of the face.** With 60 and 90 cm², the model that no search used recognised 94% and 69% of the test images. The test used digital paint and generated faces, not makeup on a person.

This report answers one question of [Research to do](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md): how much paint is necessary, and where, for an effect on recognition models that are not face-api? The patterns are Ghostyles, digital makeup patterns that you can try on your face in the [Ghostyle Showroom](/ghostyle-showroom.html).

An AI model made this report: Claude Fable 5.2 of Anthropic, with the Claude Science plugin, in a chat with the maintainer of Ghostmaxxing, on 29 December 2026. Claude wrote the code of the test, ran it and wrote this text. No other person repeated the test.

A drawing of the three candidates on the map of the face is in [`scripts-dev/research/transfer/results/candidates.svg`](https://github.com/vecna/ghostmaxxing/blob/main/scripts-dev/research/transfer/results/candidates.svg).

## Context

The tools on the site use one recognition model, face-api. The maintenance scripts have two more engines, YuNet with SFace and SCRFD with ArcFace. Earlier measurements gave four facts:

- With 30 cm² of paint, ArcFace recognised at least 91% of the poses with each of 300 patterns. A search had nothing to select ([Ghostyles and other recognition models](/docs/develop/recognition-models.html)).
- With the same painted area, only paint on the centre of the face had an effect on InsightFace.
- Light and dark areas in the opposite order had more effect than more paint.
- A pattern that looked good with small models failed with a larger one ([Claude Opus science](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/claude-opus-science.md)).

That report used the same 20 faces to design the patterns and to measure them. This research separates the two steps.

## The request

The chat was in Italian. This is a summary of the request.

1. Divide the 98 generated faces in two fixed groups: one to search patterns and one to test them. The second group never enters the search.
2. Search patterns with 60, 90 and 120 cm² of paint, in three ways with the same number of evaluations: random, guided, and random in the centre of the face.
3. Guide the search with one model at a time (face-api, `yunet-sface`, `scrfd-arcface`) and measure with all of them.
4. For the final test, use a model that no search used: `buffalo_l` of InsightFace.
5. Compare the best patterns with `science-negative-centre`, `panda` and `tiger`. Find the smallest area that has an effect on all the models, or say that it was not found.
6. Correct for the selection of the best of many patterns: the final numbers come from the test group only.

The rules: no invented number, one result for each model at its own threshold, never a mean of the models, and the number of images, the interval and the limits with each result.

## Method

### Faces and groups

The faces are the 98 generated faces of the synthetic face set, version 0.1. They are not real persons. Each identity has one frontal image and eight other poses: 20° to a side, 12° up or down, and four diagonal turns.

A seed divides the identities in two groups of 49. `protocol.json` has the lists.

| Group | Identities | Painted images | Use |
|---|---|---|---|
| Search, evaluation | 16 | 16, one pose for each identity | The score of each pattern in a search |
| Search, validation | 33 | 33, one pose for each identity | The selection of one pattern for each search, and of the candidates |
| Test, set A | 49 | 98, two poses for each identity | The table of the searches |
| Test, sets A and B | 49 | 392, all the eight poses | The table of the candidates and of the reference Ghostyles |

The reference of each painted image is the clean frontal image of the same identity. An image is recognised if the model finds the face and the distance from the reference is at or below the threshold of the model.

### Paint and area

The paint is digital and opaque. It has two colours, the dark `#1a1a20` and the light `#f6f4ee` of `science-negative`. The renderer of the tools paints it on the MediaPipe mesh and keeps the eyes and the opening of the mouth free.

A pattern is one state for each cell of a grid on the map of the face: no paint, dark or light. The grid has 16 × 16 squares, and 144 of them are cells on the face. A cell on the centre of the face is a square of about 1.4 cm.

The painted area is in cm² on a frontal picture, with the scale of the Ghostyle Fuzzer: the diameter of the iris is 1.17 cm. The area of each cell is the mean of the 49 frontal images of the search group.

The paint of all the 144 cells is 159 cm² on the frontal images of the test group. Thus 60, 90 and 120 cm² are about 38%, 58% and 77% of the front of the face. A pattern is on the mesh, thus it paints the same part of each face and not the same area: the first table gives the range.

### Three searches

Each search measures 60 patterns with one model, on the 16 evaluation images. The recipes are in `scripts-dev/research/transfer/recipes/`.

- Random: two to six patches start on random cells of the face, each with a random colour, dark or light. One random patch at a time takes one cell beside it, until the area is the area of the recipe. A seed gives the pattern.
- Random in the centre: the same patterns, but only on the cells nearest to the centre of the face, with 1.25 times the area of the recipe. With 120 cm², these cells are almost the whole face, thus this search has 60 and 90 cm² only.
- Guided: an evolution strategy with a map. The first 20 patterns are the first 20 of the random search. Then there are four generations of 10 patterns. Five of them come from a map: for each cell and each colour, the map says if the measured patterns with paint there have a higher score than the others, and the new pattern paints the cells with the highest values. The other five are changed copies of the four best patterns: some paint moves, a patch changes colour, or two patterns mix. The search knows only the score of each pattern, thus it works with each model and with a detector that finds no face.

The settings of the guided search were selected on an invented score, before the first search.

The score of a pattern for one model is the mean, on the 16 images, of the distance divided by the threshold of the model, with 1.25 as the highest value for one image. An image with no face counts as 1.25. The scores of two models are not comparable.

A random pattern does not depend on a model, thus the three models measured the same 60 random patterns of each recipe. The random search "with face-api" is the selection of the best of them by the score of face-api.

### Selection

1. Each search gives its three best patterns by score. The same model measures them on the 33 validation images. The one with the highest score is the selected pattern of the search. There are 24 searches: 8 recipes and 3 models.
2. The three models measure each selected pattern on the validation images. For each area, the candidate is the selected pattern with the lowest part of recognised images for the model that recognises the most.

Thus there is one candidate for each area, and the test group had no part in the choice. The three candidates are Ghostyle files in `scripts-dev/research/transfer/candidates/`. They are not in the gallery.

### The four models

| Name in this report | Finds the face | Compares the face | Match threshold | Different persons accepted | Use |
|---|---|---|---|---|---|
| face-api | TinyFaceDetector | dlib model | 0.60 | 7.2% | Search and test |
| SFace | YuNet | SFace | 1.128 | 9.3% | Search and test |
| InsightFace small | SCRFD 500MF | ArcFace, MobileFaceNet | 1.24 | 8.2% | Search and test |
| InsightFace large | SCRFD 10GF | ArcFace, ResNet50 | 1.247 | 8.2% | Test only |

"Small" is the package `buffalo_s` of InsightFace and "large" is the package `buffalo_l`. The first three thresholds are the ones of the maintenance scripts. InsightFace publishes no threshold for the large files. Its threshold here is the largest one that does not accept more different persons than the small files at 1.24. The last column and this calculation use the clean images of the search group only: the frontal image of each identity, compared with the nine images of each other identity, 21168 pairs. The rates were not measured on the test group.

face-api has the two passes of the tools: the second one accepts a detection with a score from 0.1. The page of this research does the two passes in one run of the detector. On 96 painted images, the one run and the two runs gave the same detection and the same descriptor.

The large files ran in a temporary folder, with the settings of `scrfd-arcface`. They are not in the repository. Their licence permits non-commercial research only.

### The rule for an effect

The rule was written in `protocol.json` before the first measurement of the test group.

- Each result has a 95% interval. The interval takes 2000 random samples of the 49 identities, with all the images of each one, because the images of one identity are not independent.
- A pattern has an effect on a model if the upper limit of the interval of the recognised images is below 50%.
- The smallest area with an effect is the smallest area where the candidate has an effect on each of the four models.

## Results

All the numbers of this section come from the test group. A low number means that the pattern has an effect.

### Candidates and reference Ghostyles

Images recognised, in percent of 392 painted images of 49 identities, with the 95% interval. The painted area is the mean of the 49 frontal images of the test group, with the smallest and the largest face.

| Pattern | Painted area, cm² | face-api | SFace | InsightFace small | InsightFace large |
|---|---|---|---|---|---|
| No paint | 0 | 99.7 (99.2 to 100) | 100 (100 to 100) | 100 (100 to 100) | 100 (100 to 100) |
| `transfer-candidate-60` | 61.2 (53.4 to 75.2) | 2 (0.5 to 4.1) | 16.6 (10.7 to 23) | 49.7 (42.1 to 58.2) | 94.1 (91.1 to 96.7) |
| `transfer-candidate-90` | 91.9 (80.9 to 113.1) | 0 (0 to 0) | 0 (0 to 0) | 17.3 (10.2 to 25.3) | 69.4 (62 to 76.5) |
| `transfer-candidate-120` | 122.7 (105.3 to 152) | 0.3 (0 to 0.8) | 0.8 (0 to 2) | 3.1 (0.5 to 6.6) | 18.6 (12.5 to 25.3) |
| `science-negative-centre` | 133.6 (115.2 to 165.9) | 0.3 (0 to 0.8) | 5.6 (2.8 to 8.7) | 2 (0 to 4.6) | 5.9 (2.3 to 10.5) |
| `panda` | 144.1 (123 to 179.3) | 1 (0 to 2.6) | 6.1 (3.3 to 8.9) | 4.3 (1 to 8.7) | 7.9 (3.8 to 13) |
| `tiger` | 124 (107.2 to 153.2) | 4.3 (1.8 to 7.9) | 1.8 (0.3 to 3.8) | 0.5 (0 to 1.3) | 3.1 (1 to 5.9) |

- The smallest area with an effect on the four models is 120 cm². `transfer-candidate-120` has an effect on each model. The highest upper limit is 25.3%, for InsightFace large.
- `transfer-candidate-90` has an effect on the three models of the search. InsightFace large, which no search used, recognises 69.4% of the images.
- `transfer-candidate-60` has an effect on face-api and on SFace. InsightFace small recognises 49.7% of the images and the interval goes to 58.2%, thus the rule gives no effect. InsightFace large recognises 94.1%.
- The three reference Ghostyles have an effect on the four models. They paint 124 to 144 cm², which is 78% to 91% of the front of the face.
- On InsightFace large, the reference Ghostyles are stronger than `transfer-candidate-120`. This model recognises more images with the candidate: 12.8 points more than with `science-negative-centre` (interval 6.9 to 19.1), 10.7 more than with `panda` (3.3 to 17.6) and 15.6 more than with `tiger` (9.2 to 22.4). `tiger` paints almost the same area as the candidate, thus the area does not explain this difference.

No area between 90 and 120 cm² was tested, and none below 60 or above 120.

Images where the model finds a face, in percent of the same 392 images. An image without a face counts as not recognised.

| Pattern | face-api | SFace | InsightFace small | InsightFace large |
|---|---|---|---|---|
| No paint | 100 | 100 | 100 | 100 |
| `transfer-candidate-60` | 57.4 | 74.2 | 100 | 100 |
| `transfer-candidate-90` | 29.6 | 40.3 | 99.7 | 100 |
| `transfer-candidate-120` | 24.7 | 30.6 | 99.7 | 99.7 |
| `science-negative-centre` | 19.6 | 71.7 | 100 | 100 |
| `panda` | 76 | 98.5 | 100 | 100 |
| `tiger` | 91.8 | 86.7 | 100 | 100 |

With the three candidates, TinyFaceDetector finds the face in 57.4%, 29.6% and 24.7% of the images, and YuNet in 74.2%, 40.3% and 30.6%. For face-api and SFace, a large part of the effect is on the detection. The two detectors of InsightFace find the face in 99.7% of the images or more: for these models the effect is on the comparison.

### The model of the search and the model of the measurement

Each row is the selected pattern of one search. The numbers are the images recognised, in percent of the 98 images of set A (49 identities), with the 95% interval. The three models measured the same random patterns, thus two or three searches can select the same pattern.

| Area, cm² | Search | Model of the search | Pattern | face-api | SFace | InsightFace small | InsightFace large |
|---|---|---|---|---|---|---|---|
| 60 | Random | face-api | `rt-60-random-008` | 8.2 (3.1 to 13.3) | 19.4 (11.2 to 28.6) | 83.7 (76.5 to 90.8) | 96.9 (92.9 to 100) |
| 60 | Random | SFace | `rt-60-random-008` | 8.2 (3.1 to 13.3) | 19.4 (11.2 to 28.6) | 83.7 (76.5 to 90.8) | 96.9 (92.9 to 100) |
| 60 | Random | InsightFace small | `rt-60-random-008` | 8.2 (3.1 to 13.3) | 19.4 (11.2 to 28.6) | 83.7 (76.5 to 90.8) | 96.9 (92.9 to 100) |
| 60 | Random in the centre | face-api | `rt-60-centre-039` | 2 (0 to 5.1) | 25.5 (16.3 to 34.7) | 76.5 (66.3 to 85.7) | 94.9 (90.8 to 99) |
| 60 | Random in the centre | SFace | `rt-60-centre-022` | 13.3 (6.1 to 20.4) | 17.3 (10.2 to 24.5) | 88.8 (81.6 to 94.9) | 95.9 (91.8 to 99) |
| 60 | Random in the centre | InsightFace small | `rt-60-centre-019` | 7.1 (3.1 to 12.2) | 34.7 (26.5 to 43.9) | 73.5 (64.3 to 82.7) | 92.9 (87.8 to 96.9) |
| 60 | Guided | face-api | `rt-60-guided-faceapi-046` | 5.1 (1 to 11.2) | 58.2 (46.9 to 69.4) | 83.7 (76.5 to 90.8) | 93.9 (88.8 to 98) |
| 60 | Guided | SFace | `rt-60-guided-sface-038` | 15.3 (8.2 to 22.4) | 20.4 (12.2 to 29.6) | 77.6 (69.4 to 85.7) | 95.9 (91.8 to 99) |
| 60 | Guided | InsightFace small | `rt-60-guided-arcface-047` | 2 (0 to 5.1) | 17.3 (10.2 to 25.5) | 46.9 (36.7 to 57.1) | 94.9 (89.8 to 99) |
| 90 | Random | face-api | `rt-90-random-004` | 2 (0 to 5.1) | 24.5 (16.3 to 32.7) | 52 (41.8 to 63.3) | 85.7 (78.6 to 92.9) |
| 90 | Random | SFace | `rt-90-random-033` | 2 (0 to 5.1) | 1 (0 to 3.1) | 26.5 (17.3 to 35.7) | 77.6 (69.4 to 85.7) |
| 90 | Random | InsightFace small | `rt-90-random-019` | 12.2 (5.1 to 20.4) | 9.2 (4.1 to 14.3) | 24.5 (15.3 to 34.7) | 72.4 (62.2 to 81.6) |
| 90 | Random in the centre | face-api | `rt-90-centre-034` | 0 (0 to 0) | 0 (0 to 0) | 17.3 (9.2 to 26.5) | 66.3 (57.1 to 75.5) |
| 90 | Random in the centre | SFace | `rt-90-centre-034` | 0 (0 to 0) | 0 (0 to 0) | 17.3 (9.2 to 26.5) | 66.3 (57.1 to 75.5) |
| 90 | Random in the centre | InsightFace small | `rt-90-centre-034` | 0 (0 to 0) | 0 (0 to 0) | 17.3 (9.2 to 26.5) | 66.3 (57.1 to 75.5) |
| 90 | Guided | face-api | `rt-90-guided-faceapi-028` | 0 (0 to 0) | 6.1 (2 to 11.2) | 33.7 (24.5 to 42.9) | 77.6 (69.4 to 85.7) |
| 90 | Guided | SFace | `rt-90-guided-sface-032` | 0 (0 to 0) | 2 (0 to 5.1) | 41.8 (29.6 to 54.1) | 85.7 (79.6 to 91.8) |
| 90 | Guided | InsightFace small | `rt-90-guided-arcface-049` | 0 (0 to 0) | 4.1 (1 to 8.2) | 16.3 (9.2 to 25.5) | 72.4 (64.3 to 80.6) |
| 120 | Random | face-api | `rt-120-random-012` | 1 (0 to 3.1) | 0 (0 to 0) | 3.1 (0 to 7.1) | 26.5 (16.3 to 36.7) |
| 120 | Random | SFace | `rt-120-random-010` | 0 (0 to 0) | 0 (0 to 0) | 8.2 (3.1 to 14.3) | 25.5 (15.3 to 36.7) |
| 120 | Random | InsightFace small | `rt-120-random-017` | 0 (0 to 0) | 6.1 (1 to 12.2) | 1 (0 to 3.1) | 27.6 (18.4 to 36.7) |
| 120 | Guided | face-api | `rt-120-guided-faceapi-020` | 0 (0 to 0) | 0 (0 to 0) | 8.2 (3.1 to 14.3) | 36.7 (26.5 to 48) |
| 120 | Guided | SFace | `rt-120-guided-sface-025` | 1 (0 to 3.1) | 0 (0 to 0) | 6.1 (2 to 11.2) | 19.4 (11.2 to 28.6) |
| 120 | Guided | InsightFace small | `rt-120-guided-arcface-055` | 1 (0 to 3.1) | 0 (0 to 0) | 2 (0 to 5.1) | 18.4 (10.2 to 27.6) |

- The painted area decides the result of the model that no search used. InsightFace large recognises 92.9% to 96.9% of the images with each selected pattern of 60 cm², 66.3% to 85.7% with 90 cm², and 18.4% to 36.7% with 120 cm². The model of the search and the type of the search change this column much less.
- On the models of the search, the model that selects counts. With 60 cm², InsightFace small recognises 46.9% of the images with the pattern of its own guided search, and 73.5% to 88.8% with the patterns of the other searches.
- face-api selects badly for the other models. With 90 cm², the random pattern that face-api selected is recognised in 24.5% of the images by SFace and in 52% by InsightFace small. The random patterns that SFace and InsightFace small selected are at 1% and 9.2% for SFace, and at 26.5% and 24.5% for InsightFace small.
- A pattern of a search with InsightFace small has almost the same effect on SFace as a pattern of a search with SFace. With 90 cm², SFace recognises 0% to 9.2% of the images with the first ones and 0% to 2% with the second ones. The opposite direction is weaker: with 60 cm², InsightFace small recognises 77.6% to 88.8% of the images with the patterns of the searches with SFace.

### The guided search and the centre against the random search

The difference between the selected pattern of a search and the selected pattern of the random search with the same area and the same model, in percentage points of recognised images, on set A. A negative number means that the search found a stronger pattern than the random search. The interval compares the two patterns on the same identities.

| Area, cm² | Search | Model of the search | Measured with | Difference |
|---|---|---|---|---|
| 60 | Random in the centre | face-api | face-api | -6.1 (-12.2 to 0) |
| 60 | Random in the centre | face-api | InsightFace large | -2 (-6.1 to 2) |
| 60 | Random in the centre | SFace | SFace | -2 (-11.2 to 7.1) |
| 60 | Random in the centre | SFace | InsightFace large | -1 (-5.1 to 3.1) |
| 60 | Random in the centre | InsightFace small | InsightFace small | -10.2 (-21.4 to 0) |
| 60 | Random in the centre | InsightFace small | InsightFace large | -4.1 (-9.2 to 1) |
| 60 | Guided | face-api | face-api | -3.1 (-10.2 to 5.1) |
| 60 | Guided | face-api | InsightFace large | -3.1 (-7.1 to 0) |
| 60 | Guided | SFace | SFace | 1 (-10.2 to 11.2) |
| 60 | Guided | SFace | InsightFace large | -1 (-6.1 to 3.1) |
| 60 | Guided | InsightFace small | InsightFace small | -36.7 (-48 to -25.5) |
| 60 | Guided | InsightFace small | InsightFace large | -2 (-6.1 to 2) |
| 90 | Random in the centre | face-api | face-api | -2 (-5.1 to 0) |
| 90 | Random in the centre | face-api | InsightFace large | -19.4 (-30.6 to -8.2) |
| 90 | Random in the centre | SFace | SFace | -1 (-3.1 to 0) |
| 90 | Random in the centre | SFace | InsightFace large | -11.2 (-21.4 to -1) |
| 90 | Random in the centre | InsightFace small | InsightFace small | -7.1 (-16.3 to 3.1) |
| 90 | Random in the centre | InsightFace small | InsightFace large | -6.1 (-16.3 to 3.1) |
| 90 | Guided | face-api | face-api | -2 (-5.1 to 0) |
| 90 | Guided | face-api | InsightFace large | -8.2 (-16.3 to 0) |
| 90 | Guided | SFace | SFace | 1 (-2 to 5.1) |
| 90 | Guided | SFace | InsightFace large | 8.2 (0 to 17.3) |
| 90 | Guided | InsightFace small | InsightFace small | -8.2 (-17.3 to 2) |
| 90 | Guided | InsightFace small | InsightFace large | 0 (-10.2 to 10.2) |
| 120 | Guided | face-api | face-api | -1 (-3.1 to 0) |
| 120 | Guided | face-api | InsightFace large | 10.2 (-1 to 21.4) |
| 120 | Guided | SFace | SFace | 0 (0 to 0) |
| 120 | Guided | SFace | InsightFace large | -6.1 (-14.3 to 2) |
| 120 | Guided | InsightFace small | InsightFace small | 1 (0 to 3.1) |
| 120 | Guided | InsightFace small | InsightFace large | -9.2 (-19.4 to 2) |

- One search of 15 found a pattern that is clearly stronger for its own model than the pattern of the random search: the guided search with InsightFace small and 60 cm², with 36.7 points fewer recognised images (25.5 to 48). The same pattern is not stronger for InsightFace large: 2 points fewer (6.1 fewer to 2 more).
- For InsightFace large, each of the nine intervals of the guided search includes zero. With 60 evaluations, the guided search gave no advantage that the model outside the search confirms.
- With 90 cm², the pattern of the centre is stronger for InsightFace large than the random pattern of face-api (19.4 points, 8.2 to 30.6) and than the random pattern of SFace (11.2 points, 1 to 21.4). The interval for the random pattern of InsightFace small includes zero. The three searches in the centre selected the same pattern, thus these are three comparisons of one pattern.
- With 60 cm², no interval for InsightFace large excludes zero.

## The search group

The numbers of this section come from the search group, with 16 images for each pattern. They describe the patterns that the searches had to select from. They are not results.

### The random patterns

For each model: the median of the images recognised in percent, the lowest pattern, and the number of the 60 patterns below 50%.

| Area, cm² | Patterns | face-api | SFace | InsightFace small |
|---|---|---|---|---|
| 60 | Random | 43.8, 0, 34 | 81.3, 6.3, 10 | 93.8, 43.8, 1 |
| 60 | Random in the centre | 12.5, 0, 59 | 56.3, 6.3, 25 | 81.3, 50, 0 |
| 90 | Random | 6.3, 0, 59 | 18.8, 0, 45 | 50, 6.3, 28 |
| 90 | Random in the centre | 0, 0, 60 | 6.3, 0, 57 | 18.8, 0, 56 |
| 120 | Random | 0, 0, 60 | 0, 0, 60 | 6.3, 0, 57 |

With 60 cm² on the whole face, InsightFace small recognises 93.8% of the images with the median random pattern, and one pattern of 60 is below 50%. With 90 cm² the median is 50%, and 18.8% when the paint is in the centre. With 90 cm² in the centre and with 120 cm², face-api recognises no image with the median pattern: a selection with face-api has almost nothing to select there. InsightFace large is not in this table, because no step of the search can use it.

### Two models and the same patterns

The rank correlation of Spearman between the scores that two models give to the same 60 random patterns. It is 1 if the two models put the patterns in the same order, and 0 if the two orders have no relation.

| Area, cm² | Patterns | face-api and SFace | face-api and InsightFace small | SFace and InsightFace small |
|---|---|---|---|---|
| 60 | Random | 0.57 | 0.75 | 0.74 |
| 60 | Random in the centre | 0.44 | 0.15 | 0.33 |
| 90 | Random | 0.41 | 0.36 | 0.68 |
| 90 | Random in the centre | 0.53 | 0.25 | 0.14 |
| 120 | Random | 0.66 | 0.16 | 0.43 |

On the whole face, SFace and InsightFace small give a similar order to the random patterns: 0.74 with 60 cm² and 0.68 with 90 cm². In the centre the correlation is 0.33 and 0.14. Thus the two models agree on where the paint must be. When all the patterns are in the centre, the differences that are left do not go well from one model to the other. With 60 patterns, a correlation between -0.25 and 0.25 can come from chance.

### Where the paint is

The rank correlation between the score of a random pattern and its painted area in each of the four bands of the Ghostyle Fuzzer, and its area of dark paint. A positive number means that the patterns with more paint there have a higher score. Each row has 60 patterns of the whole face.

| Area, cm² | Model | Forehead | Eyes | Nose and cheeks | Mouth and chin | Dark paint |
|---|---|---|---|---|---|---|
| 60 | face-api | -0.19 | 0.41 | 0.09 | -0.23 | 0.39 |
| 60 | SFace | 0.33 | 0.68 | -0.2 | -0.7 | 0.27 |
| 60 | InsightFace small | -0.01 | 0.48 | 0.06 | -0.43 | 0.33 |
| 90 | face-api | -0.14 | 0.02 | 0.16 | 0.01 | 0.54 |
| 90 | SFace | 0.27 | 0.55 | -0.06 | -0.64 | 0.36 |
| 90 | InsightFace small | 0.35 | 0.56 | -0.13 | -0.63 | -0.01 |
| 120 | face-api | -0.2 | 0.23 | -0.02 | 0.08 | 0.59 |
| 120 | SFace | 0.21 | 0.38 | -0.12 | -0.35 | 0.53 |
| 120 | InsightFace small | 0.58 | 0.57 | -0.35 | -0.61 | -0.03 |

- For SFace and InsightFace small, a pattern with more paint in the band of the eyes has a higher score (0.38 to 0.68), and a pattern with more paint on the mouth and the chin has a lower score (-0.35 to -0.7). The area is fixed, thus paint on the chin is paint that is not on the eyes.
- For face-api, the band of the eyes counts with 60 cm² only (0.41). Dark paint counts with each area (0.39 to 0.59).
- For InsightFace small with 90 and 120 cm², the part of dark paint has no relation with the score (-0.01 and -0.03).

## What the results say

1. How much paint: 120 cm² of opaque paint in blocks, about 77% of the front of the face, was necessary for an effect on the four models. 90 cm² was sufficient for the three models of the search and not for InsightFace large. 60 cm² was sufficient for face-api and SFace only. The three reference Ghostyles, with 124 to 144 cm², are in the same range.
2. Where: the paint must be on the centre of the face, and the band of the eyes counts most. Paint on the mouth and the chin in the place of the eyes makes a pattern weaker. This agrees with the earlier test of 31 patterns.
3. A test with the models of the search is too good. The candidate of 90 cm² had no recognised validation image with the three models of the search. InsightFace large recognises 69.4% of the test images. The last fact of the list in [Context](#context) is thus measured again, with faces that the search did not see.
4. The area counts more than the search. For the model outside the search, the guided search was not better than the random one, and the model of the search changed little. Experiment 7 of [Other recognition models in the web tools](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md#other-recognition-models-in-the-web-tools) asks which of two causes gave no pattern for ArcFace: the model that selects, or the type of the search. With 60 cm², the two causes are real for InsightFace small: it recognises 46.9% of the images with the pattern of its own guided search, and 83.7% with the pattern of its own random search and with the pattern of the guided search of face-api. But the two together gave no pattern for InsightFace large below 120 cm²: there the painted area is the limit.
5. SFace and ArcFace: this answers experiment 6 of the same section. The two models agree on the position of the paint. A pattern of a search with InsightFace small works on SFace. A pattern of a search with SFace is weaker on InsightFace small.
6. The shape counts too. With almost the same area, `tiger` is stronger than `transfer-candidate-120` on InsightFace large. Sixty evaluations on blocks of two colours did not find a pattern as strong as the three reference Ghostyles. This research does not say which property of these three makes the difference.

## Limits

- The paint is digital and opaque. Real makeup can have less effect: in the earlier test with InsightFace large, the half transparent negative was recognised in 92.5% of the images and the opaque one in 2.5%.
- The faces are generated. Generated faces are more alike than real faces, and they can be easier or more difficult than photographs of persons.
- The reference image and the painted image come from the same generator, with the same light. This is the easiest case for a model.
- The thresholds are permissive. A system in use can have a stricter threshold, and then more patterns have an effect. A system can also accept larger distances, or show the nearest persons to an operator.
- A "cm²" here is an area on a frontal picture of the mean face of the search group. The pattern is on the mesh, thus it paints the same part of each face, and not the same area: the table gives the range.
- The patterns are blocks on a grid of about 1.4 cm, with two colours. The result is for this type of pattern. Other shapes, other colours or a finer grid can need less paint, or more.
- Each search has 60 evaluations on 16 images. A longer search can find better patterns. The comparison between the random search and the guided search is for this number of evaluations only.
- The candidate of each area is one pattern. Another seed gives another candidate.
- 49 identities give wide intervals. A difference of a few points between two patterns has no meaning.
- These are four open models. The models of the systems in use are not public. Read [why a result is not a guarantee](/docs/understand/#limits).
- A person sees these patterns. The test does not measure what people near you do.
- `science-negative-centre` was designed with 20 of the 98 faces. This research does not know which ones: some can be in the test group, and then its result here is too good. `panda` and `tiger` are older than the face set.

## What was not done

- No area between 90 and 120 cm², below 60 or above 120.
- No real makeup, no real person, and no clean image from another day, another light or another camera: experiments 3, 4 and 5 of [Transfer to other models](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md#transfer-to-other-models) are still to do.
- No pattern made only for the eyes, only for the nose or only for the jaw. The table of the bands is a correlation in random patterns, not a test of each band.
- Each search ran one time, with one seed. The difference between two runs of the same search is not known.
- No stricter threshold. All the results are at one permissive threshold for each model.
- The false match rate of each threshold was not measured on the test group.
- No small image, as from a camera far from the face.
- No step that a person can paint: the blocks are for the measurement, not a design for makeup.

Experiments to do next:

1. Search between 90 and 120 cm², with the area as a step of 10 cm², to find the limit for InsightFace large.
2. Find why `tiger` is stronger than blocks with the same area: its colours, its thin stripes, or its light parts around the eyes and the mouth.
3. Repeat each search with five seeds, to know how much of a difference between two searches is chance.

## Repeat the test

The scripts, the recipes, the two groups and the three candidates are in `scripts-dev/research/transfer/`. Read its `FOLDER-DESCRIPTION.md` first. The measurements are not in the repository: each command writes them to `scratch/research-transfer/`.

```bash
node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface
T=scripts-dev/research/transfer/transfer.mjs
for engine in face-api yunet-sface scrfd-arcface; do node $T search --engine $engine; done
for engine in face-api yunet-sface scrfd-arcface; do node $T rerank --engine $engine; done
for engine in face-api yunet-sface scrfd-arcface; do node $T cross --engine $engine; done
for engine in face-api yunet-sface scrfd-arcface; do node $T thresholds --engine $engine; done
node $T thresholds --engine buffalo-l --models-dir <folder>
node $T candidates
for engine in face-api yunet-sface scrfd-arcface; do node $T test --stage 1 --engine $engine && node $T test --stage 2 --engine $engine; done
node $T test --stage 1 --engine buffalo-l --models-dir <folder>
node $T test --stage 2 --engine buffalo-l --models-dir <folder>
node $T painted
node $T analyse
```

`<folder>` has the two files of [`buffalo_l.zip`](https://github.com/deepinsight/insightface/releases/tag/v0.7). The command checks their SHA-256.

| File | SHA-256 |
|---|---|
| `det_10g.onnx` | `5838f7fe053675b1c7a08b633df49e7af5495cee0493c7dcf6697200b85b5b91` |
| `w600k_r50.onnx` | `4c06341c33c2ca1f86781dab0e829f88ad5b64be9fba56e56bc9ebdefc619e43` |

On a computer with two processor cores and no GPU, one painted image took 0.1 seconds with SFace and with InsightFace small, 0.6 seconds with face-api and 1.3 seconds with InsightFace large. The whole test took about 3 hours with the two cores.

`candidates` writes the three Ghostyle files again. With the same seed, the same face set and the same model files, the searches give the same patterns.
