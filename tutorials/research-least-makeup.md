# Least makeup

**The painted area predicts better than the contrast with the skin when a model recognises the face again, but the area alone is not sufficient: with the same area, paint that is 10% to 20% fainter often has no effect any more.** The test used digital paint and generated faces, not makeup on a person.

This report answers two questions of the section "Least makeup" of [Research to do](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md). How much paint can a person remove from a Ghostyle before the result changes? Which is the better measure of "invasive": the painted area, or the contrast between the paint and the skin? A Ghostyle is a digital makeup pattern that you can try on your face in the [Ghostyle Showroom](/ghostyle-showroom.html).

An AI model made this report: Claude Opus 5.6 of Anthropic, in a chat with the maintainer of Ghostmaxxing, on 29 December 2026. Claude wrote the code, ran it and wrote this text. No other person repeated the test.

## Short answers

- **face-api:** from two Ghostyles with separate marks, a person can remove a large part of the paint. The median is 74% of the painted area for `dazzle-split-lines` and 52% for `dazzle-broken-bridge`. On 10 of 20 faces, one pink line across the nose is sufficient.
- **YuNet with SFace:** less. The median is 23% and 34% for the same two Ghostyles.
- **SCRFD with ArcFace:** almost nothing. `dazzle-split-lines` has no effect on any of the 20 faces, and `dazzle-broken-bridge` has an effect on 2. The two Ghostyles that work on most faces have a median of 79% and 97% of the face painted, and only a smaller size decreases this area.
- **Area or contrast:** the area is the better predictor with each of the three models. The advantage does not come from each Ghostyle: for `dazzle-broken-bridge` the two measures are equal with face-api and with YuNet and SFace.

## Method

### Faces, poses and models

1. The face set is version 0.1 of the generated faces (98 faces, `gstmxx-backend/storage/research/false-positives/v0.1`). A random order with a fixed seed selected 20 faces before the first measurement. Five other faces selected the fourth Ghostyle.
2. The poses are front, left (20°) and down (12°).
3. The clean frontal image is the reference. The painted frontal image is thus the same photograph with paint.
4. The three models measure the same patterns, each one at its own match threshold: face-api 0.60, YuNet with SFace 1.128, SCRFD with ArcFace (`buffalo_s`) 1.24. [The match threshold](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md#the-match-threshold) tells where the values come from. There is no mean of the models, and a distance of one model is not compared with a distance of another one.

Each model recognised each of the 20 clean faces in the three poses.

### Success

A pattern works on one face with one model if, in each of the three poses, the model finds no face or the distance is above the threshold. This rule was written before the measurement. For face-api, a face that only the second pass of the tools finds (score from 0.1 to 0.5) is a found face.

### Ghostyles and parts

The experiment removes one part at a time. A part is one shape, or some shapes that make one mark.

| Ghostyle | Shapes | Parts | How the shapes are divided |
|---|---:|---:|---|
| `dazzle-split-lines` | 6 | 6 | One shape for each part: five lines and a block on one eye. |
| `dazzle-broken-bridge` | 12 | 7 | Stripes 1 and 2, 3 and 4, 5 and 6 in pairs, each with one black and one white stripe. Stripe 7. The three short bars on the cheek. The mark on the chin. The block on one eye. |
| `science-negative-centre` | 2 | 3 | The dark area. The light shape has two separate marks, thus it is two parts: around the eyes and around the mouth. |
| `dazzle-false-jaw` | 4 | 4 | One shape for each part: white face, black jaw, two black marks on the eyes. |

The request for this experiment named the first three. The fourth one had to work with SCRFD and ArcFace too. On the five other faces, `panda` and `dazzle-false-jaw` worked on 5 of 5 with this model. `dazzle-false-jaw` had one more result with the other two models, 14 of 15 cells in total against 13.

### Steps

1. **Guided removal.** Measure the pattern without each one of its parts. Keep the pattern with the most effect: the one where the pose nearest to a match is the farthest from it. Do it again until the model recognises the face with each possible removal. The last pattern that works is the least pattern.
2. **Smaller.** Make all the parts of the least pattern smaller together, in steps of 10%, until the model recognises the face.
3. **Random order, the control.** Remove the parts in five random orders for each face. The first rule stops at the first failure. The second rule puts back a part that cannot be removed and goes on with the next one.
4. **Fainter.** Keep the area of the least pattern and decrease the opacity in steps of 10%, until the model recognises the face. This step was not in the first design. It was added after the results of SCRFD with ArcFace, because the removal of parts does not separate the area from the contrast.

### Measures

- **Painted area:** the `coverage` of the Ghostyle Fuzzer, on the frontal image: the part of the face oval with visible paint (opacity of 10% or more). The oval includes the eyes and the mouth.
- **Contrast:** the mean difference of lightness (L* of CIELAB, from 0 to 100) between each painted point and the skin. The skin is the median colour of the face above the base of the nose, without eyes and brows. The files also have the colour difference CIEDE2000.

## How much paint can go away

Each cell has the median of the faces where the complete pattern works, and the range in parentheses. The area is in percent of the face oval.

| Model | Ghostyle | Complete pattern works on | Area, complete | Area, least parts | Area, least parts and size | Parts |
|---|---|---:|---:|---:|---:|---:|
| face-api | `dazzle-split-lines` | 20 of 20 | 38 (37 to 40) | 10 (8 to 26) | 7 (3 to 22) | 6 to 1.5 (1 to 3) |
| face-api | `dazzle-broken-bridge` | 20 of 20 | 54 (52 to 56) | 26 (14 to 35) | 23 (12 to 35) | 7 to 3 (2 to 4) |
| face-api | `science-negative-centre` | 20 of 20 | 79 (77 to 83) | 79 (28 to 83) | 33 (15 to 54) | 3 to 1 (1 to 2) |
| face-api | `dazzle-false-jaw` | 20 of 20 | 97 (95 to 99) | 96 (17 to 99) | 37 (11 to 88) | 4 to 1 (1 to 3) |
| YuNet + SFace | `dazzle-split-lines` | 13 of 20 | 38 (37 to 40) | 29 (25 to 39) | 28 (12 to 38) | 6 to 4 (3 to 6) |
| YuNet + SFace | `dazzle-broken-bridge` | 19 of 20 | 54 (52 to 56) | 37 (30 to 45) | 32 (19 to 39) | 7 to 4 (3 to 4) |
| YuNet + SFace | `science-negative-centre` | 19 of 20 | 79 (77 to 83) | 79 (77 to 83) | 54 (36 to 78) | 3 to 1 (1 to 1) |
| YuNet + SFace | `dazzle-false-jaw` | 18 of 20 | 97 (95 to 99) | 97 (95 to 99) | 87 (53 to 98) | 4 to 1 (1 to 3) |
| SCRFD + ArcFace | `dazzle-split-lines` | 0 of 20 | | | | |
| SCRFD + ArcFace | `dazzle-broken-bridge` | 2 of 20 | 55 (54 to 56) | 48 (44 to 52) | 33 (27 to 39) | 7 to 4.5 (4 to 5) |
| SCRFD + ArcFace | `science-negative-centre` | 15 of 20 | 79 (77 to 83) | 79 (77 to 83) | 68 (56 to 78) | 3 to 1 (1 to 2) |
| SCRFD + ArcFace | `dazzle-false-jaw` | 18 of 20 | 97 (95 to 99) | 97 (95 to 99) | 81 (53 to 97) | 4 to 2 (1 to 2) |

- **Fewer parts is not less paint when the parts are one on the other.** In `science-negative-centre` and `dazzle-false-jaw`, the small marks are on a large area. The marks can go away, and the large area stays. The pattern is simpler, and the painted area is the same.
- **The dark area of `science-negative-centre` is sufficient alone.** This is the least pattern on 18 of 20 faces with face-api, 19 of 19 with YuNet and SFace, and 13 of 15 with SCRFD and ArcFace. On these faces the light areas around the eyes and the mouth are not necessary.
- **The least pattern changes with the face.** With `dazzle-broken-bridge` and face-api, the most frequent set of parts is the least pattern of only 3 faces of 20.

[This picture](https://github.com/vecna/ghostmaxxing/blob/main/scripts-dev/research/least-makeup/figures/least-patterns.webp) shows the complete patterns and the least patterns on the first face of the measurement.

## Does the guided choice matter?

The table has the painted area that a random order leaves, minus the area that the guided removal leaves, in points of the face oval. A positive number means that the random order leaves more paint. The number is the mean of the faces, with the 95% interval.

| Model | Ghostyle | Faces | Random, stop at the first failure | Random, try each part |
|---|---|---:|---:|---:|
| face-api | `dazzle-split-lines` | 20 | +8.2 (5.2 to 10.9) | +3.5 (0.7 to 6.1) |
| face-api | `dazzle-broken-bridge` | 20 | +14.2 (11.4 to 17.0) | +6.9 (4.4 to 9.8) |
| face-api | `science-negative-centre` | 20 | -11.8 (-16.9 to -5.7) | -13.0 (-18.3 to -6.8) |
| face-api | `dazzle-false-jaw` | 20 | +4.9 (-4.9 to 16.6) | +4.0 (-5.6 to 15.3) |
| YuNet + SFace | `dazzle-split-lines` | 13 | +5.7 (3.6 to 8.0) | +0.3 (-0.6 to 1.3) |
| YuNet + SFace | `dazzle-broken-bridge` | 19 | +10.3 (7.7 to 12.8) | +1.3 (-0.4 to 3.1) |
| YuNet + SFace | `science-negative-centre` | 19 | -1.8 (-4.2 to 0) | -2.4 (-5.3 to 0) |
| YuNet + SFace | `dazzle-false-jaw` | 18 | -0.5 (-1.7 to 0) | -0.5 (-1.7 to 0) |
| SCRFD + ArcFace | `science-negative-centre` | 15 | 0 (0 to 0) | 0 (0 to 0) |
| SCRFD + ArcFace | `dazzle-false-jaw` | 18 | 0 (0 to 0) | 0 (0 to 0) |

`dazzle-broken-bridge` with SCRFD and ArcFace is not in the table: it has 2 faces.

- The guided choice removes more paint than a random order that stops at the first failure, for the two Ghostyles with separate marks.
- A large part of this advantage comes from the fact that the guided removal tries each part. When the random order tries each part too, the advantage stays with face-api and is not visible with YuNet and SFace.
- With `science-negative-centre` and face-api, a random order leaves less paint. The guided removal keeps the most effect, and the dark area has the most effect and the most paint. To find the least area, the search must select on the area and not on the effect.

## Which measure predicts the change

### Patterns of the same step

When parts go away, the area decreases and the effect decreases. The area thus has an advantage along the path. To remove it, this comparison uses only patterns of one step of the guided removal: the same face, the same number of parts, and only the missing part is different. For each pair with one pattern that works and one that does not, the table tells how often the pattern that works has the larger area, or the larger contrast. A random answer is 50%.

| Model | Faces | Pairs | Area | Contrast | Area minus contrast |
|---|---:|---:|---:|---:|---:|
| face-api | 20 | 530 | 69% (63 to 74) | 38% (32 to 43) | +31 (23 to 39) |
| YuNet + SFace | 20 | 764 | 77% (73 to 80) | 63% (58 to 68) | +13 (8 to 20) |
| SCRFD + ArcFace | 18 | 188 | 95% (89 to 99) | 47% (37 to 55) | +48 (36 to 61) |

The advantage of the area is not the same for each Ghostyle. The table has the difference in points, area minus contrast.

| Ghostyle | face-api | YuNet + SFace | SCRFD + ArcFace |
|---|---:|---:|---:|
| `dazzle-split-lines` | +74 (63 to 84) | +3 (-12 to 17) | no effect |
| `dazzle-broken-bridge` | 0 (-10 to 11) | 0 (-8 to 10) | 2 faces only |
| `science-negative-centre` | 0 (0 to 0) | 0 (-3 to 3) | +4 (0 to 8) |
| `dazzle-false-jaw` | +88 (73 to 100) | +91 (82 to 99) | +82 (71 to 92) |

The large differences have a simple reason. In `dazzle-false-jaw`, the white area is large and has a low contrast on light skin, and it is the part that the pattern needs. In `dazzle-split-lines` with face-api, the pink line has a low contrast in lightness, and it is the part that the pattern needs most often. With the colour difference in place of the lightness, the area is better in the total of each model too.

### One limit for all the faces

This comparison uses patterns of different faces, from the random orders. It asks if one value, for example "40% of the face", can separate the patterns that work from the others on all the faces. The area is right in 76% of the pairs with face-api (73 to 78), 87% with YuNet and SFace (86 to 90), and 88% with SCRFD and ArcFace (81 to 92). The contrast is right in 39% (37 to 41), 52% (49 to 56) and 49% (44 to 54).

### Smaller or fainter

The two comparisons above have a weakness: the parts of a Ghostyle are opaque, thus the contrast changes little and has less occasion to show an effect. The last step changes one thing at a time. The table has the median of what is left of the least pattern at the last step that works.

| Model | Ghostyle | Smaller: area left | Fainter: contrast left | Faces where 90% opacity already fails |
|---|---|---:|---:|---:|
| face-api | `dazzle-split-lines` | 57% | 100% | 9 of 20 |
| face-api | `dazzle-broken-bridge` | 100% | 100% | 12 of 20 |
| face-api | `science-negative-centre` | 42% | 79% | 0 of 20 |
| face-api | `dazzle-false-jaw` | 51% | 90% | 9 of 20 |
| YuNet + SFace | `dazzle-split-lines` | 100% | 91% | 3 of 13 |
| YuNet + SFace | `dazzle-broken-bridge` | 88% | 81% | 5 of 19 |
| YuNet + SFace | `science-negative-centre` | 70% | 91% | 3 of 19 |
| YuNet + SFace | `dazzle-false-jaw` | 91% | 95% | 9 of 18 |
| SCRFD + ArcFace | `science-negative-centre` | 87% | 100% | 8 of 15 |
| SCRFD + ArcFace | `dazzle-false-jaw` | 84% | 100% | 15 of 18 |

A small loss of opacity changes the result with the same area. At 80% opacity or before, the least pattern stops working in 55 of 80 cases with face-api, 48 of 69 with YuNet and SFace, and 32 of 35 with SCRFD and ArcFace (all the Ghostyles). The contrast is thus not without importance: it does not tell which part to keep, but the paint must stay opaque.

**What to use.** Give the painted area as the measure of the makeup, and always give the opacity with it. Do not use the mean contrast with the skin alone.

## Limits

- **The paint is digital.** It has a flat colour and an exact edge. The result of the opacity tells that real makeup, which is not fully opaque, can need more area than this report says. No person was painted.
- **The faces are generated, and they are 20.** The median lightness of the skin is L* 64, with a range from 55 to 80. No face has a skin below L* 54, and the contrast depends on the skin. Read the [limits of each result](/docs/understand/#limits).
- **The reference is the same photograph as the painted frontal image.** This is the easiest case for a model. In the first patterns that the model recognises again, the frontal pose is a match in 154 of 198 with face-api, 161 of 171 with YuNet and SFace, and 80 of 84 with SCRFD and ArcFace. With a reference from another day, the least pattern can be smaller. This is not measured.
- **The least pattern is the least one for this search.** The guided removal does not test each combination of parts, and the parts become smaller together. A different order can give less paint, and the random orders show it.
- **"Invasive" is a judgement of a person.** This report tells which measure predicts the answer of a model. It does not tell which makeup a person finds more visible.
- **The four Ghostyles are not a sample of all the patterns.** The difference between area and contrast changes with the Ghostyle.
- **The result depends on the threshold.** The three thresholds are permissive. With a stricter one, less paint is sufficient.
- The intervals come from 2000 random samples of the faces. They are not corrected for the number of comparisons.

## Checks

- The script `scripts-dev/false-positives.cjs` measured seven patterns, complete and reduced, on 6 of the 20 faces. In 330 images of the three models, the answer (recognised or not) was the same as in this experiment in each image. The median difference of the distance was below 0.000001, and the largest one was 0.020 with face-api, 0.002 with YuNet and SFace, and 0.001 with SCRFD and ArcFace.
- face-api ran one detection pass at 0.1 in the place of two passes at 0.5 and 0.1. On 180 images the two methods gave the same detection and the same distance.

## Repeat the test

The code, the design, each measurement and the reduced patterns are in [`scripts-dev/research/least-makeup/`](https://github.com/vecna/ghostmaxxing/tree/main/scripts-dev/research/least-makeup). The measurement has 4826 patterns in 14478 images. It took less than two hours on a computer with two processor cores and no GPU, thus the sample was not reduced.

```bash
node scripts-dev/recognition-models/setup.mjs yunet-sface
node scripts-dev/recognition-models/setup.mjs scrfd-arcface
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine face-api
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine yunet-sface
node scripts-dev/research/least-makeup/least-makeup.mjs measure --engine scrfd-arcface
node scripts-dev/research/least-makeup/least-makeup.mjs analyse
```

`measure` continues a run that stopped. With the files of the repository it has nothing to measure: use `--output <folder>` for a new measurement.

## Experiments to do

1. Paint the least pattern of one person with real makeup, and measure it with the three models. Then add opacity, not area, and measure again.
2. Use a reference from another day and another camera, and find the least pattern again.
3. Measure faces with a skin below L* 54. The white and black parts then have a different contrast with the same area.
4. Search on the area: at each step, remove the part with the most paint that the pattern does not need.
5. Ask persons which of two patterns is more invasive, and compare the answers with the area and the contrast.
