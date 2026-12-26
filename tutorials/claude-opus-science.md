# Claude Opus science

**A pattern that swaps the light and the dark areas in the centre of the face confuses the four models of this test.** Paint on a large area is not sufficient. The test used digital paint and generated faces, not makeup on a person.

This report has 31 patterns, each one made for one experiment, and the result of each one with four recognition models. The patterns are Ghostyles, digital makeup patterns that you can try on your face in the [Ghostyle Showroom](/ghostyle-showroom.html). Their ids start with `science-`.

An AI model made this report: Claude Opus 5.6 of Anthropic, with the Claude Science plugin, in a chat with the maintainer of Ghostmaxxing, on 25 and 26 December 2026. Claude designed the patterns, wrote the code of the test, ran it and wrote this text. No other person repeated the test.

![The 31 patterns on one generated face, with the images that the InsightFace large model recognised](/images/various/claude-opus-science-patterns.webp)

## Context

The tools on the site use one recognition model, face-api. On 24 December 2026 the maintenance scripts got two more engines: YuNet with SFace, and InsightFace. The small patterns that the Ghostyle Fuzzer finds with face-api had no effect on them. The numbers are in [Ghostyles and other recognition models](/docs/develop/recognition-models.html).

On 25 December the larger files of InsightFace were measured for the first time, with five Ghostyles. They were stronger again: two patterns that had some effect on the small files had much less effect on the large ones. This test starts from that result.

## The prompts

The chat was in Italian. This is a summary of the requests that made this report.

1. The question: which types of patterns can be unexpected for these models, which are much more accurate than face-api?
2. The request for this report: make a new Ghostyle for each experiment. Write a Markdown file with the name `claude-opus-science`. Explain the context, the prompt and all the results. Put it in `tutorials/` and deliver a patch.

These rules came from earlier requests in the same chat and from [AGENTS.md](https://github.com/vecna/ghostmaxxing/blob/main/AGENTS.md):

- Do not write a number that was not measured, or that has no source.
- Give the result of each model separately. Do not calculate a mean of the models, and do not compare the distances of two models.
- Do not put the files of InsightFace in the repository, on the site or in the Docker image.
- Do not send a face descriptor or an image of a person.

## Method

### The four models

| Name in this report | Finds the face | Compares the face | Match threshold | Wrong pairs accepted |
|---|---|---|---|---|
| face-api | TinyFaceDetector | dlib model | 0.60 | 9.5% |
| SFace | YuNet | SFace | 1.128 | 6.8% |
| InsightFace small | SCRFD 500MF | ArcFace, MobileFaceNet | 1.24 | 8.0% |
| InsightFace large | SCRFD 10GF | ArcFace, ResNet50 | 1.239 | 8.2% |

"Small" is the package `buffalo_s` of InsightFace, 16 MB, which the Ghostyle Fuzzer can download. "Large" is the package `buffalo_l`, 191 MB, which no tool of Ghostmaxxing uses. The names come from InsightFace.

The first three thresholds are the ones of the maintenance scripts. The threshold of the large model was calculated to accept almost the same part of the wrong pairs as the small one. A wrong pair has the images of two different persons, without paint. The last column is the part of 760 wrong pairs that the model accepts as one person.

### Faces and paint

1. The faces are 20 of the 98 generated faces of the synthetic set, version 0.1. They are not real persons.
2. The clean frontal image of each face is the reference.
3. The same face is painted in two other poses: 20° to the side and 12° down. This gives 40 painted images for each pattern.
4. The paint is digital. It has one flat colour and it hides the shadows of the skin. The renderer keeps the eyes and the opening of the mouth free.
5. An image is recognised if the model finds the face and the distance from the reference is at or below the threshold. face-api has the two passes of the tools: the second one accepts a weaker detection.

The painted area is the part of the face map that has paint, without the eyes. The map is flat, thus it is not an area in cm².

### Three rounds

The patterns were designed in three rounds. Each round used the results of the round before it, on the same 20 faces.

1. Round 1, 18 patterns: change one thing at a time. The position, the size of the parts, the colour, the light and dark areas, false parts of a face, and shading.
2. Round 2, 8 patterns: check that the result of the squares does not come from their position, and test less paint, irregular dots, lines and soft paint.
3. Round 3, 5 patterns: find which part of the negative is necessary.

The large model was measured only after round 2, and it changed the conclusion. Until then, small squares looked like the best answer.

On 26 December the patterns became Ghostyle files with fewer points. A changed shape needs a new measurement, thus all the numbers in this report were measured again on the final files. The first versions left a ring without paint around the eyes, about 1 pixel wide on these images. In the final files the paint goes to the edge of the eye. On the same images, the answer (recognised or not) of the first version and of the final file is the same in 97% of 1520 readings of InsightFace small, and in 95% of 640 readings of InsightFace large.

## Results

The first table has the images where each model recognises the person, in percent of the 40 painted images. A low number means that the pattern has an effect. The painted area is in percent of the face map.

| Pattern | Painted area | face-api | SFace | InsightFace small | InsightFace large |
|---|---|---|---|---|---|
| No paint | 0 | 100 | 100 | 100 | 100 |
| `science-negative` | 100 | 0 | 2.5 | 0 | 2.5 |
| `science-negative-centre` | 61 | 0 | 5 | 7.5 | 7.5 |
| `science-negative-upper` | 47 | 35 | 47.5 | 80 | 97.5 |
| `science-negative-soft` | 100 | 25 | 55 | 65 | 92.5 |
| `science-negative-light-only` | 28 | 10 | 37.5 | 60 | 77.5 |
| `science-negative-dark-only` | 72 | 42.5 | 90 | 85 | 95 |
| `science-half-black-half-white` | 100 | 5 | 0 | 10 | 17.5 |
| `science-camouflage` | 100 | 0 | 0 | 2.5 | 2.5 |
| `science-white-face` | 100 | 2.5 | 7.5 | 10 | 15 |
| `science-black-white-squares` | 100 | 0 | 0 | 0 | 0 |
| `science-pink-green-squares` | 100 | 0 | 0 | 12.5 | 25 |
| `science-large-squares` | 35 | 37.5 | 60 | 82.5 | 97.5 |
| `science-large-squares-shifted` | 35 | 7.5 | 72.5 | 92.5 | 100 |
| `science-medium-squares` | 35 | 0 | 7.5 | 17.5 | 75 |
| `science-medium-squares-shifted` | 35 | 0 | 2.5 | 17.5 | 62.5 |
| `science-medium-squares-25` | 25 | 0 | 32.5 | 52.5 | 92.5 |
| `science-medium-squares-15` | 15 | 2.5 | 70 | 75 | 95 |
| `science-medium-squares-centre` | 29 | 0 | 0 | 15 | 65 |
| `science-medium-squares-soft` | 35 | 72.5 | 72.5 | 85 | 92.5 |
| `science-fine-squares` | 35 | 0 | 0 | 5 | 25 |
| `science-dots` | 35 | 0 | 2.5 | 10 | 35 |
| `science-diagonal-lines` | 35 | 0 | 7.5 | 62.5 | 87.5 |
| `science-centre-patch` | 35 | 0 | 5 | 62.5 | 82.5 |
| `science-eye-band` | 35 | 67.5 | 70 | 100 | 100 |
| `science-forehead-patch` | 35 | 82.5 | 80 | 100 | 100 |
| `science-lower-patch` | 35 | 77.5 | 100 | 100 | 100 |
| `science-one-side` | 35 | 95 | 97.5 | 100 | 100 |
| `science-edge-ring` | 35 | 100 | 100 | 100 | 100 |
| `science-false-eyes` | 5 | 95 | 100 | 100 | 100 |
| `science-false-eyes-band` | 35 | 2.5 | 20 | 95 | 100 |
| `science-contour` | 33 | 85 | 87.5 | 97.5 | 100 |
| `panda` (gallery) | not calculated | 0 | 15 | 5 | 10 |
| `tiger` (gallery) | not calculated | 5 | 0 | 0 | 0 |

One image is 2.5%. The 95% interval, calculated over the persons, goes up to 17.5 points on each side. Do not read a meaning in a small difference between two patterns.

The second table has other readings of the same images, also in percent. "Small" and "Large" are the two InsightFace models:

- Found: the model finds a face. An image without a face counts as not recognised.
- Nearest: for InsightFace large, the correct person is the nearest of the 20 persons, also when the distance is above the threshold. With a random answer, it is 5%.
- Strict: InsightFace large recognises the person with a strict threshold, which accepts none of the 760 wrong pairs.

| Pattern | face-api, found | SFace, found | Small, found | Large, found | Large, nearest | Large, strict |
|---|---|---|---|---|---|---|
| No paint | 100 | 100 | 100 | 100 | 100 | 95 |
| `science-negative` | 25 | 75 | 100 | 100 | 60 | 0 |
| `science-negative-centre` | 27.5 | 85 | 100 | 100 | 85 | 0 |
| `science-negative-upper` | 90 | 100 | 100 | 100 | 97.5 | 40 |
| `science-negative-soft` | 100 | 100 | 100 | 100 | 100 | 32.5 |
| `science-negative-light-only` | 100 | 100 | 100 | 100 | 90 | 12.5 |
| `science-negative-dark-only` | 97.5 | 100 | 100 | 100 | 100 | 42.5 |
| `science-half-black-half-white` | 37.5 | 72.5 | 100 | 100 | 62.5 | 0 |
| `science-camouflage` | 27.5 | 27.5 | 85 | 97.5 | 40 | 0 |
| `science-white-face` | 97.5 | 95 | 100 | 100 | 72.5 | 0 |
| `science-black-white-squares` | 37.5 | 5 | 100 | 97.5 | 57.5 | 0 |
| `science-pink-green-squares` | 22.5 | 0 | 100 | 100 | 80 | 0 |
| `science-large-squares` | 92.5 | 92.5 | 100 | 100 | 100 | 50 |
| `science-large-squares-shifted` | 82.5 | 90 | 100 | 100 | 100 | 62.5 |
| `science-medium-squares` | 30 | 52.5 | 100 | 100 | 97.5 | 7.5 |
| `science-medium-squares-shifted` | 50 | 35 | 100 | 100 | 90 | 7.5 |
| `science-medium-squares-25` | 70 | 92.5 | 100 | 100 | 100 | 27.5 |
| `science-medium-squares-15` | 97.5 | 100 | 100 | 100 | 97.5 | 62.5 |
| `science-medium-squares-centre` | 42.5 | 42.5 | 100 | 100 | 97.5 | 0 |
| `science-medium-squares-soft` | 100 | 100 | 100 | 100 | 100 | 30 |
| `science-fine-squares` | 15 | 0 | 35 | 37.5 | 35 | 5 |
| `science-dots` | 100 | 12.5 | 42.5 | 42.5 | 37.5 | 7.5 |
| `science-diagonal-lines` | 10 | 42.5 | 95 | 97.5 | 97.5 | 42.5 |
| `science-centre-patch` | 52.5 | 62.5 | 100 | 100 | 97.5 | 10 |
| `science-eye-band` | 90 | 100 | 100 | 100 | 97.5 | 60 |
| `science-forehead-patch` | 100 | 100 | 100 | 100 | 100 | 57.5 |
| `science-lower-patch` | 90 | 100 | 100 | 100 | 100 | 75 |
| `science-one-side` | 97.5 | 100 | 100 | 100 | 100 | 90 |
| `science-edge-ring` | 100 | 100 | 100 | 100 | 100 | 87.5 |
| `science-false-eyes` | 100 | 100 | 100 | 100 | 100 | 92.5 |
| `science-false-eyes-band` | 92.5 | 100 | 100 | 100 | 100 | 57.5 |
| `science-contour` | 100 | 100 | 100 | 100 | 100 | 72.5 |
| `panda` (gallery) | 85 | 92.5 | 100 | 100 | 62.5 | 0 |
| `tiger` (gallery) | 97.5 | 77.5 | 100 | 100 | 70 | 0 |

## What the results say

The percentages in this section are for InsightFace large, if the text does not name a different model. It recognises the most painted images.

### Light and dark areas

In a usual photograph the eyes and the mouth are darker than the skin around them. `science-negative` does the opposite: dark paint on the skin, light paint around the eyes and the mouth. The model recognises 2.5% of the images.

The effect comes from the two parts together, and from the centre of the face:

| Pattern | Painted area | Recognised |
|---|---|---|
| `science-negative` | 100% | 2.5% |
| Only the dark part, `science-negative-dark-only` | 72% | 95% |
| Only the light part, `science-negative-light-only` | 28% | 77.5% |
| The two parts, only in the centre, `science-negative-centre` | 61% | 7.5% |
| The two parts, only from the nose up, `science-negative-upper` | 47% | 97.5% |

A larger painted area does not give a larger effect: `science-negative-dark-only` has more paint than `science-negative-centre`.

### Paint on the whole face

`science-camouflage` (random blots) and `science-black-white-squares` have a strong effect: 2.5% and 0%. `science-half-black-half-white` is at 17.5%, and `science-white-face`, one light colour, at 15%.

`science-pink-green-squares` has the squares of `science-black-white-squares` in two colours of almost the same lightness. It is at 25%. The change of lightness between the squares is thus a part of the effect, and not all of it.

### Position

Six patterns paint the same area, 35%, in six positions. Only the centre has an effect on InsightFace: `science-centre-patch` is at 82.5% with the large model and 62.5% with the small one. The band on the eyes, the forehead, the mouth and jaw, one side and the edge of the face are at 100% with the two models.

### Size of the parts

These patterns paint the same area, 35%, with parts of a different size. The last two columns show the problem of a test with small models.

| Pattern | Side of a square, part of the face width | Recognised by InsightFace small | Recognised by InsightFace large |
|---|---|---|---|
| `science-large-squares` | 0.17 | 82.5% | 97.5% |
| `science-medium-squares` | 0.08 | 17.5% | 75% |
| `science-fine-squares` | 0.03 | 5% | 25% |

`science-medium-squares-shifted` has the same squares in the free positions. It is at 17.5% with the small model and 62.5% with the large one, thus the effect does not come from one lucky position.

Do not select a pattern only with small models. The medium squares look like a solution for face-api, SFace and InsightFace small. The large model recognises most of the images.

With `science-fine-squares` and `science-dots`, the large model finds the face in only 37.5% and 42.5% of the images. When it finds the face, it recognises the person in 67% and 82% of the images. The effect of these two patterns is mainly on the detection, and less on the comparison. `science-fine-squares` has 225 squares, thus it is very difficult to paint by hand.

### Painted area and opacity

With medium squares, less paint has less effect: 75% with 35% of the face, 92.5% with 25%, and 95% with 15%.

Half transparent paint has much less effect than opaque paint. `science-negative-soft` is at 92.5%, and `science-medium-squares-soft` at 92.5%.

### False parts and shading

`science-false-eyes` has two false eyes with eyebrows on the cheeks. `science-contour` has the usual makeup to change the shape of a face. They have no effect: 100% and 100%.

`science-false-eyes-band` also has a dark band on the real eyes. face-api recognises 2.5% of the images, SFace 20%, and the two InsightFace models 95% and 100%. The tools on the site use face-api, thus a good result there does not say what the other models do.

### Small images

A camera far from the face gives a small image. The painted images were reduced until the face was 40 pixels wide, then enlarged again. The clean images are recognised in 100% of the cases by InsightFace small and 100% by SFace. The large model and face-api were not measured at this size. Each cell has two percentages: the images recognised, then the images where the model finds a face.

| Pattern | InsightFace small | SFace |
|---|---|---|
| No paint | 100 / 100 | 100 / 100 |
| `science-negative` | 0 / 100 | 0 / 100 |
| `science-negative-centre` | 2.5 / 100 | 0 / 100 |
| `science-negative-upper` | 40 / 100 | 5 / 100 |
| `science-negative-soft` | 25 / 100 | 7.5 / 100 |
| `science-negative-light-only` | 20 / 100 | 10 / 100 |
| `science-negative-dark-only` | 37.5 / 100 | 17.5 / 100 |
| `science-half-black-half-white` | 2.5 / 100 | 2.5 / 100 |
| `science-camouflage` | 0 / 45 | 0 / 87.5 |
| `science-white-face` | 7.5 / 100 | 0 / 100 |
| `science-black-white-squares` | 0 / 12.5 | 0 / 10 |
| `science-pink-green-squares` | 5 / 50 | 0 / 0 |
| `science-large-squares` | 40 / 90 | 15 / 90 |
| `science-large-squares-shifted` | 35 / 97.5 | 7.5 / 97.5 |
| `science-medium-squares` | 0 / 0 | 0 / 30 |
| `science-medium-squares-shifted` | 0 / 0 | 0 / 70 |
| `science-medium-squares-25` | 0 / 0 | 0 / 55 |
| `science-medium-squares-15` | 5 / 5 | 7.5 / 97.5 |
| `science-medium-squares-centre` | 5 / 20 | 0 / 27.5 |
| `science-medium-squares-soft` | 47.5 / 100 | 25 / 100 |
| `science-fine-squares` | 0 / 0 | 0 / 0 |
| `science-dots` | 0 / 0 | 0 / 82.5 |
| `science-diagonal-lines` | 2.5 / 5 | 0 / 7.5 |
| `science-centre-patch` | 32.5 / 100 | 15 / 97.5 |
| `science-eye-band` | 95 / 100 | 67.5 / 100 |
| `science-forehead-patch` | 100 / 100 | 42.5 / 100 |
| `science-lower-patch` | 97.5 / 100 | 100 / 100 |
| `science-one-side` | 100 / 100 | 85 / 100 |
| `science-edge-ring` | 100 / 100 | 97.5 / 100 |
| `science-false-eyes` | 100 / 100 | 95 / 100 |
| `science-false-eyes-band` | 57.5 / 100 | 2.5 / 100 |
| `science-contour` | 82.5 / 100 | 80 / 100 |
| `panda` (gallery) | 0 / 100 | 2.5 / 100 |
| `tiger` (gallery) | 0 / 100 | 0 / 100 |

With a small face, the patterns with many parts have more effect and not less. InsightFace small does not find the face in most of these images.

### A possible reason

This part is not measured. The models learned from photographs with glasses, beards, masks, hats and shadows. These cover a part of the face, and they keep the usual order of light and dark. A face with the opposite order is not usual in photographs. This can be the reason for the effect of the negative.

## Limits

- Real makeup can have less effect. The half transparent negative is recognised in 92.5% of the images, and the opaque one in 2.5%. A study with paint on 20 persons gives a mean accuracy of 0.995 without a pattern and 0.802 with the best one, and it says that a simulation gives a result that is too good ([Adversarial Camouflage](https://arxiv.org/abs/2603.21867), 2026).
- An image that is not recognised can still show who the person is. With `science-negative-centre`, the correct person is the nearest of the 20 in 85% of the images. A system that accepts larger distances, or an operator who looks at the first results, can find the person.
- The threshold is permissive: each model accepts 6.8% to 9.5% of the wrong pairs. A system in use can have a stricter threshold, and then more patterns have an effect. The last column of the second table shows it: `science-medium-squares` goes from 75% to 7.5%, and `science-centre-patch` from 82.5% to 10%. The clean images go from 100% to 95%.
- The test is an exploration. It has 20 generated faces and two poses, and the three rounds used the same faces. A confirmation needs other faces.
- The faces are generated. They can be easier or more difficult than photographs of persons.
- These are four open models. The models of the systems in use are not public. Read [why a result is not a guarantee](/docs/understand/#limits).
- A person sees these patterns. The test does not measure what people near you do.

## A different method: makeup for one face

These patterns are the same for each face. A study of 2021 does the opposite: it calculates soft makeup, with usual colours, for each of 20 persons. ArcFace recognised them in 47.57% of the frames without makeup and in 1.22% with it ([Dodging Attack Using Carefully Crafted Natural Makeup](https://arxiv.org/abs/2109.06467)). The study tests one model. This report did not test that method.

## Repeat the test

The repository has the Ghostyles, the faces can be made again (`scripts-dev/false-positives/synthetic/`), and three of the four models are available:

```bash
node scripts-dev/recognition-models/setup.mjs scrfd-arcface
node scripts-dev/false-positives.cjs measure --dataset <face set> --engine scrfd-arcface \
  --ghostyles science-negative,science-negative-centre,science-camouflage
node scripts-dev/false-positives.cjs analyse --dataset <face set> --engine scrfd-arcface
```

Use `--engine yunet-sface` or `--engine face-api` for the other two. The command measures all the poses of the face set and calculates its own thresholds, thus its numbers can be different from the ones in this report.

The larger files are not in the scripts. The test used a temporary copy of the engine `scrfd-arcface` with two files of [`buffalo_l.zip`](https://github.com/deepinsight/insightface/releases/tag/v0.7), with the same settings. The licence permits non-commercial research only.

| File | SHA-256 |
|---|---|
| `det_10g.onnx` | `5838f7fe053675b1c7a08b633df49e7af5495cee0493c7dcf6697200b85b5b91` |
| `w600k_r50.onnx` | `4c06341c33c2ca1f86781dab0e829f88ad5b64be9fba56e56bc9ebdefc619e43` |

The code that made the patterns is not in the repository. The Ghostyle files are the exact patterns of the test. In each file, `generator.method` tells which thing the experiment changes, and `generator.parent` the pattern that it comes from.

## Experiments to do

1. Paint `science-negative-centre` on two persons or more with opaque makeup, and measure with the three models of the scripts.
2. Measure the patterns again on faces that no round used.
3. Find the smallest negative that has an effect: make the centre smaller, step by step.
4. Test other combinations of light and dark in the centre that look less like a mask.
