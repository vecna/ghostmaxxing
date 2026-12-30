# The match threshold: which patterns need a strict one

**With a stricter threshold more patterns have an effect, and the strongest patterns are the same at each threshold.** Videos of seven real persons confirm the strongest patterns and, in large part, the order of the patterns. They do not confirm the exact numbers: these change with the person and with the light.

This report answers two questions of [the research on the match threshold](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md#the-match-threshold). Which patterns have an effect at all the false match rates, and which ones only with a strict threshold? Does the order of the patterns change with the threshold? The patterns are the 40 Ghostyles of the gallery and 5 control patterns. A Ghostyle is a digital makeup pattern that you can try on your face.

The thresholds and the first tables are from generated faces. Generated faces are more alike than real faces. The thresholds of this report are not valid for a real system. The section [Seven real persons](#seven-real-persons) has the results with real faces.

An AI model made this report: Claude Opus 5.6 of Anthropic, in a chat with the maintainer of Ghostmaxxing, from 28 to 30 December 2026. It wrote the code, ran it, selected the images of the videos with a fixed rule and wrote this text. No other person repeated the measurement.

## Results

- **face-api:** 44 of the 45 patterns have an effect at the three rates. `science-edge-ring` has an effect at 1% and 0.1% only.
- **SFace:** 40 patterns have an effect at the three rates. Four have it at 1% and 0.1% only: `fuzz-three-bands-opaque-1044`, `science-contour`, `science-edge-ring` and `science-lower-patch`. `science-false-eyes` has it at 1% only, and this answer is not stable.
- **InsightFace:** 30 patterns have an effect at the three rates, and 15 at 1% and 0.1% only. The 15 include the three `fuzz` Ghostyles and the four random control patterns.
- **The order:** it changes in part. The strong patterns stay strong and the weak ones stay weak. Most of the change is a loss of order: at 0.1% the model recognises no pose with many patterns, and they become equal. Only three inversions between two patterns are clear, each one between the threshold of today and 0.1%.

"Effect" does not mean a strong effect. With `fuzz-six-thin-lines-1058`, SFace recognises 91 of the 96 poses at its threshold of today, and 96 without paint. The definition is in [Method](#method).

- **Real persons:** the 17 patterns that are strong with each model at each rate are strong on the seven persons too. The level of the other patterns is not the same. In normal light, SFace and InsightFace recognise the persons more than the generated faces at 1% and 0.1%. In coloured stage light, the three models recognise many patterns less.

## Method

### Faces, models and patterns

1. The faces are the 98 generated identities of the face set 0.1 of the backend.
2. The models are face-api, SFace with the detector YuNet, and ArcFace with the detector SCRFD, from the package `buffalo_s` of InsightFace. The tables call the last one InsightFace. The description of each one is in [Ghostyles and other recognition models](/docs/develop/recognition-models.html).
3. The thresholds come from the clean frontal images: 98 identities, thus 4753 pairs of two different identities.
4. The patterns are painted on 24 identities in four poses: 20° to the left and to the right, 12° up and down. This gives 96 images for each pattern. The identities and the poses are the same for each pattern and each model.
5. Each painted image is compared with the clean frontal image of the same identity. A pose is recognised if the detector finds the face and the distance is at or below the threshold.

A seed selected the 24 identities. The sample, the seeds and the definition of an effect were written in `plan.json` before the measurement. A trial of two images was done before, to measure the time. All the 784 poses need about 13 hours on two processor cores, and the limit was two hours. The measurement of the sample took 72 minutes.

### Effect and intervals

The effect of a pattern is a difference: the share of the poses recognised without paint, minus the share recognised with the pattern, at the same threshold. A pattern has an effect when the 95% interval of the difference is above 0.

Each interval is over the identities, not over the pairs or the images. The 4753 pairs are not 4753 independent tests, because each identity is in 97 of them. The intervals of the thresholds, of the poses and of the effects come from 2000 samples of the identities with replacement. The interval of Kendall's tau-b comes from the calculation without one identity each time.

## The thresholds

"Today" is the threshold that the project uses: the [match threshold](/docs/glossary/#match-threshold) of 0.60 for face-api, and the values of the scripts for the other two. The distances of two models have different scales. Do not compare them.

<!-- table:thresholds -->

| Model | Threshold today | Pairs accepted today, of 4753 | 1% | 0.1% | 0.01% |
| --- | ---: | ---: | ---: | ---: | ---: |
| face-api | 0.6 | 421: 8.9% (6.2% to 12.2%) | 0.5042 (0.4787 to 0.5296) | 0.4304 (0.3987 to 0.4609) | not calculated |
| YuNet + SFace | 1.128 | 503: 10.6% (7.3% to 14.3%) | 0.992 (0.9525 to 1.0298) | 0.867 (0.8008 to 0.946) | not calculated |
| InsightFace | 1.24 | 633: 13.3% (9.5% to 17.9%) | 1.1018 (1.0705 to 1.128) | 0.9952 (0.9456 to 1.0527) | not calculated |

<!-- /table -->

- **0.01% is not calculated.** This rate is less than one pair of 4753 (0.48 pairs). The set cannot show it, and this report does not estimate it.
- **0.1% comes from four pairs.** They have 7 or 8 identities, thus a few faces decide this threshold. The lower limit of each interval is the distance of the nearest pair of the set: the true limit can be lower.
- **The thresholds of today are more permissive than 5.5% on frontal pairs.** The earlier value of 5.5% compares a turned face with a frontal one. Two frontal images are more alike, and the rate is higher. The three models are also less equal than in the earlier comparison.

The next table shows the difference. It compares the 96 clean turned images with the frontal images of the other 97 identities, at the same thresholds. This is the comparison that a painted image also has.

<!-- table:turned -->

| Model | Comparisons | Accepted: Today | Accepted: 1% | Accepted: 0.1% |
| --- | ---: | ---: | ---: | ---: |
| face-api | 9312 | 559: 6.00% | 29: 0.31% | 1: 0.01% |
| YuNet + SFace | 9312 | 608: 6.53% | 38: 0.41% | 2: 0.02% |
| InsightFace | 9312 | 629: 6.75% | 17: 0.18% | 1: 0.01% |

<!-- /table -->

Thus the name of a rate is correct for two frontal images of generated faces only. For a turned face, the thresholds of 1% and 0.1% are stricter than their names. The command `false-positives.cjs analyse` calculates its threshold for 0.1% on turned faces, thus its value is different.

## Which patterns have an effect at each rate

The number of patterns, for each model. A pattern has a star when the answer changes at one of the two limits of the interval of a threshold.

<!-- table:effects -->

| Model | All rates | 1% and 0.1% | 0.1% only | 1% only | None | Not stable (*) | Less than half of the poses, at each rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| face-api | 44 | 1 | 0 | 0 | 0 | 0 | 33 |
| YuNet + SFace | 40 | 4 | 0 | 1 | 0 | 1 | 24 |
| InsightFace | 30 | 15 | 0 | 0 | 0 | 1 | 17 |

<!-- /table -->

The last column is a description, not a part of the plan: it was added after the results. It counts the patterns with less than half of the poses that the model recognises without paint. The patterns that have this result with each of the three models, at each rate, are 17: `panda`, `tiger`, `dazzle-false-jaw`, `science-negative`, `science-negative-centre`, `science-half-black-half-white`, `science-camouflage`, `science-white-face`, `science-black-white-squares`, `science-pink-green-squares`, `science-medium-squares`, `science-medium-squares-shifted`, `science-medium-squares-25`, `science-medium-squares-centre`, `science-fine-squares`, `science-dots` and the control `control-opaque-patch`.

The threshold can change a result from weak to strong. InsightFace recognises `science-large-squares` in 86 poses with the threshold of today, in 20 at 1% and in 1 at 0.1%.

The threshold does not change the poses where the detector finds no face. These poses are in the column "No face", and they are the same at each rate.

### How to read the three tables

The number is the poses recognised, of 96. The interval is in brackets, in poses. The first row is the same faces without paint. The patterns are in the order of the threshold of today, from the strongest to the weakest. The last column has the rates where the pattern has an effect.

An interval of "0 to 0" or "96 to 96" means that all the identities of the sample gave the same result. It does not mean that a different face gives it.

### face-api

<!-- table:face-api -->

| Pattern | No face | Today | 1% | 0.1% | Effect |
| --- | ---: | ---: | ---: | ---: | ---: |
| No paint | 0 | 96 (96 to 96) | 85 (78 to 91) | 61 (53 to 69) |  |
| `control-opaque-patch` | 66 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-broken-bridge` | 81 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-false-jaw` | 71 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-split-lines` | 70 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `fuzz-three-bands-opaque-1044` | 65 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-black-white-squares` | 57 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-centre-patch` | 57 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-dots` | 1 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-fine-squares` | 88 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-half-black-half-white` | 59 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares` | 54 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-centre` | 54 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-shifted` | 43 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-pink-green-squares` | 80 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-white-face` | 0 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `panda` | 12 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-camouflage` | 58 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-diagonal-lines` | 87 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-15` | 1 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-25` | 22 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative` | 80 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative-centre` | 73 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative-light-only` | 1 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `tiger` | 10 | 2 (0 to 5) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-false-eyes-band` | 12 | 4 (0 to 9) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `fuzz-six-thin-lines-1068` | 42 | 4 (0 to 9) | 4 (0 to 9) | 2 (0 to 5) | all rates |
| `science-negative-upper` | 10 | 10 (3 to 19) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-large-squares-shifted` | 20 | 11 (4 to 19) | 2 (0 to 5) | 0 (0 to 0) | all rates |
| `control-random-bands-1` | 67 | 14 (7 to 22) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `science-negative-soft` | 0 | 17 (9 to 27) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-large-squares` | 16 | 28 (17 to 39) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `little-mouse` | 4 | 41 (27 to 55) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `science-negative-dark-only` | 1 | 41 (27 to 55) | 3 (0 to 8) | 0 (0 to 0) | all rates |
| `science-eye-band` | 14 | 54 (41 to 66) | 10 (3 to 18) | 0 (0 to 0) | all rates |
| `science-medium-squares-soft` | 0 | 60 (47 to 73) | 14 (6 to 23) | 1 (0 to 3) | all rates |
| `control-random-lines-1` | 12 | 64 (56 to 71) | 18 (11 to 26) | 0 (0 to 0) | all rates |
| `science-forehead-patch` | 1 | 68 (58 to 77) | 9 (3 to 16) | 1 (0 to 3) | all rates |
| `science-contour` | 0 | 72 (60 to 83) | 26 (13 to 40) | 5 (0 to 12) | all rates |
| `control-random-lines-2` | 0 | 76 (68 to 84) | 25 (17 to 32) | 1 (0 to 3) | all rates |
| `fuzz-six-thin-lines-1058` | 3 | 79 (71 to 86) | 29 (17 to 40) | 3 (0 to 7) | all rates |
| `science-lower-patch` | 3 | 81 (70 to 90) | 53 (41 to 65) | 10 (4 to 17) | all rates |
| `control-random-bands-2` | 0 | 85 (78 to 91) | 32 (22 to 41) | 6 (1 to 12) | all rates |
| `science-one-side` | 2 | 85 (79 to 90) | 64 (54 to 74) | 22 (14 to 29) | all rates |
| `science-false-eyes` | 0 | 88 (81 to 94) | 62 (51 to 73) | 16 (7 to 25) | all rates |
| `science-edge-ring` | 0 | 93 (88 to 96) | 65 (55 to 75) | 20 (12 to 29) | 1% and 0.1% |

<!-- /table -->

### SFace

<!-- table:yunet-sface -->

| Pattern | No face | Today | 1% | 0.1% | Effect |
| --- | ---: | ---: | ---: | ---: | ---: |
| No paint | 0 | 96 (96 to 96) | 88 (81 to 94) | 60 (51 to 69) |  |
| `science-black-white-squares` | 90 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-camouflage` | 61 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-fine-squares` | 96 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-pink-green-squares` | 96 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `tiger` | 14 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `control-opaque-patch` | 48 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-broken-bridge` | 29 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-half-black-half-white` | 35 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative` | 38 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-dots` | 75 | 2 (0 to 6) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-centre` | 60 | 3 (0 to 6) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-false-jaw` | 60 | 4 (0 to 9) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-shifted` | 48 | 6 (2 to 11) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative-centre` | 32 | 6 (1 to 12) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-white-face` | 1 | 6 (1 to 13) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-diagonal-lines` | 63 | 6 (1 to 11) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `science-medium-squares` | 47 | 8 (3 to 14) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-centre-patch` | 31 | 11 (6 to 17) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-split-lines` | 19 | 12 (7 to 17) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `panda` | 2 | 14 (8 to 21) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-false-eyes-band` | 0 | 27 (17 to 37) | 3 (0 to 6) | 0 (0 to 0) | all rates |
| `science-medium-squares-25` | 12 | 30 (20 to 41) | 4 (1 to 8) | 0 (0 to 0) | all rates |
| `science-negative-upper` | 0 | 38 (28 to 49) | 3 (0 to 7) | 0 (0 to 0) | all rates |
| `science-negative-light-only` | 0 | 44 (32 to 56) | 2 (0 to 5) | 0 (0 to 0) | all rates |
| `science-negative-soft` | 0 | 51 (41 to 61) | 8 (3 to 14) | 0 (0 to 0) | all rates |
| `science-large-squares` | 13 | 61 (52 to 70) | 10 (5 to 16) | 0 (0 to 0) | all rates |
| `science-eye-band` | 0 | 63 (57 to 69) | 8 (3 to 14) | 0 (0 to 0) | all rates |
| `science-medium-squares-15` | 1 | 65 (57 to 73) | 16 (9 to 24) | 0 (0 to 0) | all rates |
| `little-mouse` | 0 | 65 (55 to 75) | 18 (10 to 26) | 0 (0 to 0) | all rates |
| `science-large-squares-shifted` | 6 | 68 (58 to 77) | 16 (10 to 22) | 1 (0 to 3) | all rates |
| `science-forehead-patch` | 0 | 70 (61 to 78) | 17 (9 to 25) | 0 (0 to 0) | all rates |
| `science-medium-squares-soft` | 0 | 77 (64 to 88) | 27 (18 to 37) | 2 (0 to 5) | all rates |
| `science-negative-dark-only` | 0 | 87 (80 to 93) | 36 (26 to 45) | 2 (0 to 5) | all rates |
| `science-one-side` | 0 | 87 (82 to 92) | 60 (55 to 66) | 34 (26 to 41) | all rates |
| `control-random-lines-1` | 0 | 90 (86 to 94) | 47 (38 to 55) | 11 (5 to 17) | all rates |
| `control-random-lines-2` | 0 | 90 (85 to 94) | 59 (53 to 65) | 18 (10 to 27) | all rates |
| `fuzz-six-thin-lines-1068` | 0 | 90 (86 to 94) | 64 (59 to 69) | 40 (33 to 47) | all rates |
| `control-random-bands-1` | 0 | 91 (86 to 95) | 58 (50 to 66) | 26 (18 to 34) | all rates |
| `fuzz-six-thin-lines-1058` | 0 | 91 (87 to 95) | 70 (62 to 78) | 38 (32 to 44) | all rates |
| `control-random-bands-2` | 0 | 92 (88 to 95) | 61 (53 to 69) | 32 (24 to 40) | all rates |
| `fuzz-three-bands-opaque-1044` | 0 | 92 (87 to 96) | 67 (58 to 75) | 42 (36 to 48) | 1% and 0.1% |
| `science-contour` | 0 | 94 (91 to 96) | 55 (43 to 66) | 11 (5 to 17) | 1% and 0.1% |
| `science-edge-ring` | 0 | 94 (91 to 96) | 74 (65 to 82) | 44 (37 to 51) | 1% and 0.1% |
| `science-lower-patch` | 0 | 94 (91 to 96) | 75 (67 to 83) | 47 (37 to 56) | 1% and 0.1% |
| `science-false-eyes` | 0 | 96 (96 to 96) | 83 (75 to 90) | 56 (49 to 63) | 1% only * |

<!-- /table -->

### InsightFace

<!-- table:scrfd-arcface -->

| Pattern | No face | Today | 1% | 0.1% | Effect |
| --- | ---: | ---: | ---: | ---: | ---: |
| No paint | 0 | 96 (96 to 96) | 95 (93 to 96) | 77 (69 to 85) |  |
| `science-negative` | 1 | 0 (0 to 0) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-black-white-squares` | 6 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-camouflage` | 19 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `tiger` | 0 | 1 (0 to 3) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `dazzle-false-jaw` | 1 | 2 (0 to 5) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-half-black-half-white` | 0 | 4 (0 to 9) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `panda` | 0 | 6 (1 to 12) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-dots` | 46 | 6 (2 to 11) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-fine-squares` | 74 | 9 (3 to 17) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-negative-centre` | 0 | 10 (2 to 20) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-white-face` | 0 | 14 (6 to 24) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-pink-green-squares` | 1 | 16 (9 to 24) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares` | 0 | 20 (12 to 29) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-centre` | 1 | 24 (12 to 38) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-shifted` | 0 | 25 (15 to 36) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `control-opaque-patch` | 0 | 31 (20 to 42) | 0 (0 to 0) | 0 (0 to 0) | all rates |
| `science-medium-squares-25` | 0 | 42 (30 to 54) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `science-negative-light-only` | 0 | 49 (39 to 59) | 5 (1 to 10) | 0 (0 to 0) | all rates |
| `dazzle-broken-bridge` | 2 | 55 (45 to 65) | 4 (0 to 9) | 0 (0 to 0) | all rates |
| `science-centre-patch` | 0 | 59 (47 to 71) | 1 (0 to 3) | 0 (0 to 0) | all rates |
| `science-diagonal-lines` | 2 | 61 (51 to 71) | 8 (3 to 14) | 0 (0 to 0) | all rates |
| `science-medium-squares-15` | 0 | 69 (59 to 80) | 5 (0 to 11) | 0 (0 to 0) | all rates |
| `science-negative-soft` | 0 | 71 (62 to 80) | 13 (6 to 21) | 0 (0 to 0) | all rates |
| `dazzle-split-lines` | 0 | 75 (66 to 84) | 14 (8 to 21) | 1 (0 to 3) | all rates |
| `little-mouse` | 0 | 75 (66 to 83) | 20 (12 to 28) | 0 (0 to 0) | all rates |
| `science-negative-upper` | 0 | 84 (78 to 90) | 28 (20 to 36) | 4 (1 to 8) | all rates |
| `science-large-squares` | 0 | 86 (78 to 92) | 20 (12 to 29) | 1 (0 to 3) | all rates |
| `science-false-eyes-band` | 0 | 87 (80 to 93) | 33 (24 to 42) | 2 (0 to 6) | all rates |
| `science-negative-dark-only` | 0 | 89 (83 to 94) | 28 (21 to 35) | 0 (0 to 0) | all rates |
| `science-medium-squares-soft` | 0 | 90 (83 to 95) | 25 (16 to 35) | 1 (0 to 3) | all rates |
| `science-forehead-patch` | 0 | 93 (88 to 96) | 55 (48 to 62) | 27 (19 to 35) | 1% and 0.1% |
| `science-large-squares-shifted` | 0 | 94 (91 to 96) | 31 (23 to 39) | 0 (0 to 0) | 1% and 0.1% |
| `science-eye-band` | 0 | 95 (93 to 96) | 51 (42 to 60) | 25 (17 to 33) | 1% and 0.1% |
| `science-contour` | 0 | 95 (93 to 96) | 68 (57 to 78) | 18 (10 to 26) | 1% and 0.1% |
| `science-lower-patch` | 0 | 95 (93 to 96) | 76 (68 to 84) | 46 (39 to 53) | 1% and 0.1% |
| `control-random-lines-1` | 0 | 96 (96 to 96) | 68 (60 to 77) | 45 (41 to 49) | 1% and 0.1% |
| `control-random-bands-1` | 0 | 96 (96 to 96) | 73 (66 to 80) | 49 (41 to 56) | 1% and 0.1% |
| `control-random-lines-2` | 0 | 96 (96 to 96) | 75 (67 to 83) | 44 (37 to 51) | 1% and 0.1% |
| `control-random-bands-2` | 0 | 96 (96 to 96) | 75 (68 to 82) | 48 (42 to 53) | 1% and 0.1% |
| `fuzz-six-thin-lines-1068` | 0 | 96 (96 to 96) | 78 (71 to 85) | 44 (38 to 49) | 1% and 0.1% |
| `fuzz-three-bands-opaque-1044` | 0 | 96 (96 to 96) | 78 (71 to 85) | 51 (46 to 56) | 1% and 0.1% |
| `fuzz-six-thin-lines-1058` | 0 | 96 (96 to 96) | 78 (71 to 85) | 53 (47 to 59) | 1% and 0.1% |
| `science-one-side` | 0 | 96 (96 to 96) | 85 (78 to 91) | 56 (49 to 63) | 1% and 0.1% |
| `science-false-eyes` | 0 | 96 (96 to 96) | 85 (78 to 91) | 61 (54 to 68) | 1% and 0.1% |
| `science-edge-ring` | 0 | 96 (96 to 96) | 88 (83 to 93) | 62 (55 to 70) | 1% and 0.1% * |

<!-- /table -->

## Does the order change

Kendall's tau-b is 1 when two orders are the same, and 0 when there is no relation. An inversion is a comparison of two patterns where the first one is stronger at one rate and weaker at the other. It is clear when the difference between the two patterns has an interval without 0 at each of the two rates.

<!-- table:orders -->

| Model | From, to | Kendall tau-b | Comparisons of two patterns | Reversed | Reversed, with intervals without 0 | Equal at one of the two rates only |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| face-api | Today, 1% | 0.81 (0.698 to 0.922) | 990 | 18 | 0 | 224 |
| face-api | Today, 0.1% | 0.643 (0.531 to 0.756) | 990 | 18 | 0 | 432 |
| face-api | 1%, 0.1% | 0.78 (0.657 to 0.903) | 990 | 10 | 0 | 210 |
| YuNet + SFace | Today, 1% | 0.86 (0.807 to 0.912) | 990 | 26 | 0 | 151 |
| YuNet + SFace | Today, 0.1% | 0.703 (0.657 to 0.75) | 990 | 16 | 2 | 423 |
| YuNet + SFace | 1%, 0.1% | 0.796 (0.747 to 0.845) | 990 | 6 | 0 | 282 |
| InsightFace | Today, 1% | 0.879 (0.841 to 0.917) | 990 | 17 | 0 | 152 |
| InsightFace | Today, 0.1% | 0.731 (0.657 to 0.804) | 990 | 19 | 1 | 372 |
| InsightFace | 1%, 0.1% | 0.807 (0.732 to 0.882) | 990 | 20 | 0 | 228 |

<!-- /table -->

The three clear inversions:

- **SFace, today and 0.1%:** `science-contour` is weaker than `fuzz-six-thin-lines-1068` and `science-one-side` with the threshold of today, and stronger at 0.1%.
- **InsightFace, today and 0.1%:** `science-large-squares-shifted` is weaker than `science-negative-upper` with the threshold of today, and stronger at 0.1%.

Each row has 990 comparisons, thus some clear inversions can be there by chance.

At 0.1%, face-api recognises no pose with 34 of the 45 patterns, SFace with 30 and InsightFace with 26. A strict threshold cannot put these patterns in order. The threshold of today separates the strong patterns better, for InsightFace most of all: with one pattern only, it recognises no pose.

## Seven real persons

The maintainer gave videos of seven real persons, one for each person, 9 to 18 seconds long. The persons turn the head in front of a telephone. The question: are the results the same?

The seven persons gave consent to publish the results of the group, and not their faces. Thus this report has no picture of them, and the repository has sums for all the persons together: `results-persons.json`. It has no name, no distance and no result of one person. The descriptors were in memory only, and the frames and the distances were deleted.

### What was measured

1. The reference is the most frontal frame of the video. It takes the place of the clean frontal image.
2. Twelve other frames, with the head turned 8° to 25° from the reference, take the place of the four poses. The rule selects them with the head pose only. This gives 84 images.
3. The three models, the 45 patterns and the thresholds are the same. Seven persons cannot give their own thresholds: 1% needs at least 100 pairs, thus 15 persons.
4. The rules are in `plan-persons.json`. They were written before the first comparison of two faces.

The first five persons were measured on 29 December. Two persons were added on 30 December, after these results, with the same rules. All the seven were then measured again together. The two groups are different:

- **The first five** are in normal light of a room. The maintainer says that they are the five persons of [the earlier measurement](/docs/develop/recognition-models.html#persons). At least one video is not the same: the longest was 32 seconds then, and it is 18 seconds here.
- **The two new persons** are in no earlier measurement of this project. Their videos have red, violet and yellow stage light that changes during the video. Thus this comparison cannot separate the effect of the person from the effect of the light.

The intervals are over the persons, with Student's t. A small group alone makes the results different. Thus the script also takes the same number of generated identities at random, 200 times, and compares them with the other generated ones. The columns "Scale" have the median of these repeats and the range of 90% of them. The scale was added after the results of the first model.

### Without paint

<!-- table:persons-clean -->

| Model | Rate | Threshold | Different persons accepted | No paint: persons | No paint: generated faces | Difference, in points |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| face-api | Today | 0.6 | 5 of 462 | 70 of 84: 83% (66% to 100%) | 96 of 96: 100% | -17 (-34 to +1) |
| face-api | 1% | 0.5042 | 0 of 462 | 60 of 84: 71% (48% to 95%) | 85 of 96: 89% | -17 (-41 to +7) |
| face-api | 0.1% | 0.4304 | 0 of 462 | 41 of 84: 49% (15% to 82%) | 61 of 96: 64% | -15 (-48 to +19) |
| SFace | Today | 1.128 | 0 of 504 | 82 of 84: 98% (92% to 100%) | 96 of 96: 100% | -2 (-8 to +3) |
| SFace | 1% | 0.992 | 0 of 504 | 80 of 84: 95% (84% to 100%) | 88 of 96: 92% | +4 (-9 to +16) |
| SFace | 0.1% | 0.867 | 0 of 504 | 72 of 84: 86% (66% to 100%) | 60 of 96: 63% | +23 (+2 to +44) |
| InsightFace | Today | 1.24 | 0 of 504 | 84 of 84: 100% (100% to 100%) | 96 of 96: 100% | 0 (0 to 0) |
| InsightFace | 1% | 1.1018 | 0 of 504 | 83 of 84: 99% (96% to 100%) | 95 of 96: 99% | 0 (-4 to +3) |
| InsightFace | 0.1% | 0.9952 | 0 of 504 | 78 of 84: 93% (79% to 100%) | 77 of 96: 80% | +13 (-3 to +28) |

<!-- /table -->

- **SFace and InsightFace separate the seven persons at each threshold.** They accepted no different person in 504 comparisons. In the earlier measurement they accepted 0.01% and 0.07% at the thresholds of today. For these two models, the threshold "1%" of this report is thus stricter than 1% on real persons. How much stricter is not known: 504 comparisons of seven persons cannot give a rate.
- **face-api misses clean faces.** It found no face in 7 of the 84 images without paint, and it recognised fewer clean images than on generated faces at each rate. The difference has a wide interval.
- **The loss at 0.1%** is there on the persons too. For SFace it is smaller than on generated faces.

### The patterns

"Near" is a pattern with a difference of 15 points or less between persons and generated faces. A pattern is "clearly" more or less recognised when the 95% interval of the difference has no 0.

<!-- table:persons-agreement -->

| Model | Rate | Order: tau-b | Scale for tau-b | Near, of 45 | Scale for near | Clearly more recognised | Clearly less recognised | Tau-b, two new persons only | Scale for two faces |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| face-api | Today | 0.82 | 0.83 (0.77 to 0.87) | 34 | 42 (38 to 44) | 0 | 10 | 0.50 | 0.78 (0.67 to 0.84) |
| face-api | 1% | 0.81 | 0.85 (0.76 to 0.9) | 40 | 43 (39 to 45) | 0 | 4 | 0.46 | 0.73 (0.62 to 0.85) |
| face-api | 0.1% | 0.79 | 0.76 (0.62 to 0.83) | 43 | 45 (43 to 45) | 0 | 0 | 0.52 | 0.59 (0.32 to 0.82) |
| SFace | Today | 0.79 | 0.86 (0.82 to 0.89) | 39 | 42 (40 to 45) | 0 | 7 | 0.74 | 0.82 (0.77 to 0.86) |
| SFace | 1% | 0.84 | 0.9 (0.86 to 0.93) | 42 | 43 (39 to 45) | 1 | 1 | 0.75 | 0.81 (0.76 to 0.87) |
| SFace | 0.1% | 0.85 | 0.91 (0.87 to 0.95) | 42 | 44 (41 to 45) | 1 | 0 | 0.87 | 0.85 (0.74 to 0.9) |
| InsightFace | Today | 0.84 | 0.9 (0.87 to 0.92) | 40 | 41 (37 to 44) | 1 | 2 | 0.78 | 0.84 (0.8 to 0.89) |
| InsightFace | 1% | 0.89 | 0.9 (0.87 to 0.93) | 36 | 43 (38 to 45) | 5 | 0 | 0.82 | 0.84 (0.78 to 0.89) |
| InsightFace | 0.1% | 0.85 | 0.86 (0.83 to 0.89) | 32 | 44 (41 to 45) | 8 | 0 | 0.85 | 0.83 (0.79 to 0.87) |

<!-- /table -->

**What is confirmed**

- **The strong patterns.** Each of the 17 patterns of the list above is recognised in less than half of the images that the model recognises without paint, with each model and at each rate.
- **The order, in large part.** Tau-b is from 0.79 to 0.89. It is in the scale or a little below it. The two new persons alone agree too, with one exception: with face-api at the threshold of today and at 1%, their order agrees much less than the order of two generated faces.
- **The effect of a strict threshold.** With SFace and InsightFace, some patterns have an effect at the strict rates only, as with generated faces. No inversion of two patterns is clear with the persons.

**What is not confirmed**

- **The numbers at the strict rates, for InsightFace.** It recognises some weak and medium patterns clearly more on the persons, and none clearly less. With generated faces, the three `fuzz` Ghostyles have an effect at 1%. On the persons this effect does not show, and InsightFace recognises 81% to 92% of these images.
- **The numbers at the threshold of today, for face-api and SFace.** They recognise some patterns clearly less on the persons.
- **One level for all the persons.** The first five persons alone gave a different result: SFace and InsightFace recognised them more at 1% and 0.1%, and no pattern had a difference of more than 15 points in the other direction. With the two new persons alone, at the threshold of today, 16 patterns with face-api, 20 with SFace and 20 with InsightFace are more than 15 points below the generated faces, and none is above.

The number of a pattern on generated faces is thus not a prediction for one person. The group of the strongest patterns is a more stable result.

### Each pattern

Images recognised, in percent of 84. The number in brackets is the percentage on generated faces, of 96. The mark "!" is a clear difference. The strongest patterns are first.

<!-- table:persons-patterns -->

| Pattern | face-api, today | face-api, 1% | face-api, 0.1% | SFace, today | SFace, 1% | SFace, 0.1% | InsightFace, today | InsightFace, 1% | InsightFace, 0.1% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| No paint | 83 (100) | 71 (89) | 49 (64) | 98 (100) | 95 (92) | 86 (63) | 100 (100) | 99 (99) | 93 (80) |
| `science-black-white-squares` | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (1) | 0 (0) | 0 (0) |
| `science-camouflage` | 0 (1) | 0 (0) | 0 (0) | 1 (0) | 0 (0) | 0 (0) | 0 (1) | 0 (0) | 0 (0) |
| `dazzle-false-jaw` | 0 (0) | 0 (0) | 0 (0) | 0 (4) | 0 (0) | 0 (0) | 4 (2) | 0 (0) | 0 (0) |
| `panda` | 1 (1) | 0 (0) | 0 (0) | 2 (15) ! | 0 (0) | 0 (0) | 0 (6) | 0 (0) | 0 (0) |
| `science-dots` | 2 (0) | 0 (0) | 0 (0) | 1 (2) | 0 (0) | 0 (0) | 2 (6) | 0 (0) | 0 (0) |
| `science-fine-squares` | 1 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 5 (9) | 0 (0) | 0 (0) |
| `science-half-black-half-white` | 0 (0) | 0 (0) | 0 (0) | 1 (1) | 0 (0) | 0 (0) | 8 (4) | 0 (0) | 0 (0) |
| `science-pink-green-squares` | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 11 (17) | 0 (0) | 0 (0) |
| `tiger` | 0 (2) | 0 (0) | 0 (0) | 5 (0) | 0 (0) | 0 (0) | 7 (1) | 0 (0) | 0 (0) |
| `science-medium-squares` | 0 (0) | 0 (0) | 0 (0) | 1 (8) ! | 0 (0) | 0 (0) | 13 (21) | 0 (0) | 0 (0) |
| `science-negative` | 0 (1) | 0 (0) | 0 (0) | 10 (1) | 0 (0) | 0 (0) | 5 (0) | 0 (0) | 0 (0) |
| `science-white-face` | 0 (0) | 0 (0) | 0 (0) | 7 (6) | 0 (0) | 0 (0) | 12 (15) | 0 (0) | 0 (0) |
| `dazzle-broken-bridge` | 0 (0) | 0 (0) | 0 (0) | 1 (1) | 0 (0) | 0 (0) | 21 (57) ! | 0 (4) | 0 (0) |
| `science-negative-centre` | 1 (1) | 0 (0) | 0 (0) | 10 (6) | 0 (0) | 0 (0) | 18 (10) | 0 (0) | 0 (0) |
| `science-diagonal-lines` | 0 (1) | 0 (0) | 0 (0) | 2 (6) | 1 (1) | 0 (0) | 27 (64) ! | 2 (8) | 0 (0) |
| `control-opaque-patch` | 0 (0) | 0 (0) | 0 (0) | 5 (1) | 0 (0) | 0 (0) | 31 (32) | 0 (0) | 0 (0) |
| `science-medium-squares-centre` | 0 (0) | 0 (0) | 0 (0) | 14 (3) | 1 (0) | 0 (0) | 20 (25) | 0 (0) | 0 (0) |
| `science-medium-squares-25` | 1 (1) | 0 (0) | 0 (0) | 2 (31) ! | 0 (4) ! | 0 (0) | 35 (44) | 0 (1) | 0 (0) |
| `science-medium-squares-shifted` | 1 (0) | 0 (0) | 0 (0) | 7 (6) | 0 (0) | 0 (0) | 32 (26) | 4 (1) | 0 (0) |
| `science-centre-patch` | 0 (0) | 0 (0) | 0 (0) | 6 (11) | 1 (0) | 0 (0) | 45 (61) | 2 (1) | 0 (0) |
| `dazzle-split-lines` | 0 (0) | 0 (0) | 0 (0) | 18 (13) | 10 (1) | 1 (0) | 58 (78) | 14 (15) | 1 (1) |
| `science-medium-squares-15` | 2 (1) | 0 (0) | 0 (0) | 27 (68) ! | 17 (17) | 2 (0) | 61 (72) | 10 (5) | 0 (0) |
| `science-false-eyes-band` | 6 (4) | 0 (0) | 0 (0) | 18 (28) | 0 (3) | 0 (0) | 81 (91) | 43 (34) | 2 (2) |
| `science-negative-light-only` | 2 (1) | 0 (0) | 0 (0) | 60 (46) | 11 (2) | 1 (0) | 81 (51) ! | 12 (5) | 0 (0) |
| `science-large-squares` | 7 (29) ! | 0 (1) | 0 (0) | 29 (64) ! | 11 (10) | 0 (0) | 87 (90) | 33 (21) | 12 (1) |
| `science-large-squares-shifted` | 1 (11) ! | 0 (2) | 0 (0) | 30 (71) ! | 7 (17) | 2 (1) | 85 (98) | 50 (32) | 15 (0) ! |
| `science-negative-upper` | 6 (10) | 1 (0) | 0 (0) | 38 (40) | 5 (3) | 0 (0) | 89 (88) | 48 (29) | 8 (4) |
| `little-mouse` | 12 (43) ! | 0 (1) | 0 (0) | 64 (68) | 18 (19) | 1 (0) | 83 (78) | 18 (21) | 0 (0) |
| `science-negative-soft` | 18 (18) | 0 (0) | 0 (0) | 55 (53) | 27 (8) | 1 (0) | 71 (74) | 33 (14) | 1 (0) |
| `science-eye-band` | 19 (56) ! | 0 (10) ! | 0 (0) | 44 (66) ! | 12 (8) | 2 (0) | 90 (99) | 71 (53) | 21 (26) |
| `science-negative-dark-only` | 10 (43) ! | 1 (3) | 0 (0) | 65 (91) | 44 (38) | 17 (2) | 81 (93) | 45 (29) | 4 (0) |
| `science-forehead-patch` | 54 (71) | 6 (9) | 0 (1) | 58 (73) | 7 (18) | 0 (0) | 95 (97) | 80 (57) ! | 44 (28) |
| `science-medium-squares-soft` | 49 (63) | 10 (15) | 0 (1) | 74 (80) | 46 (28) | 6 (2) | 94 (94) | 63 (26) ! | 13 (1) |
| `fuzz-six-thin-lines-1068` | 7 (4) | 2 (4) | 1 (2) | 87 (94) | 68 (67) | 46 (42) | 96 (100) | 81 (81) | 61 (46) |
| `control-random-bands-1` | 10 (15) | 0 (1) | 0 (0) | 88 (95) | 75 (60) | 42 (27) | 99 (100) | 88 (76) | 71 (51) |
| `fuzz-three-bands-opaque-1044` | 0 (0) | 0 (0) | 0 (0) | 89 (96) | 73 (70) | 54 (44) | 100 (100) | 92 (81) | 76 (53) ! |
| `control-random-bands-2` | 50 (89) ! | 12 (33) ! | 1 (6) | 82 (96) | 63 (64) | 32 (33) | 94 (100) | 83 (78) | 69 (50) |
| `control-random-lines-1` | 25 (67) ! | 12 (19) | 1 (0) | 90 (94) | 62 (49) | 36 (11) | 98 (100) | 89 (71) ! | 75 (47) ! |
| `control-random-lines-2` | 46 (79) ! | 7 (26) ! | 0 (1) | 85 (94) | 69 (61) | 30 (19) | 95 (100) | 85 (78) | 74 (46) ! |
| `fuzz-six-thin-lines-1058` | 33 (82) ! | 25 (30) | 7 (3) | 92 (95) | 76 (73) | 49 (40) | 100 (100) | 92 (81) | 70 (55) |
| `science-contour` | 70 (75) | 44 (27) | 5 (5) | 94 (98) | 81 (57) ! | 49 (11) ! | 99 (99) | 93 (71) ! | 75 (19) ! |
| `science-lower-patch` | 55 (84) | 39 (55) | 26 (10) | 96 (98) | 83 (78) | 61 (49) | 100 (99) | 88 (79) | 74 (48) |
| `science-false-eyes` | 58 (92) ! | 32 (65) ! | 17 (17) | 93 (100) | 87 (86) | 73 (58) | 99 (100) | 92 (89) | 87 (64) ! |
| `science-one-side` | 81 (89) | 54 (67) | 31 (23) | 90 (91) | 74 (63) | 49 (35) | 99 (100) | 98 (89) ! | 86 (58) ! |
| `science-edge-ring` | 85 (97) | 65 (68) | 38 (21) | 98 (98) | 90 (77) | 70 (46) | 100 (100) | 95 (92) | 86 (65) ! |

<!-- /table -->

### Limits of the videos

- Seven persons are few, and they are not a sample of a population.
- The two new persons and the coloured light come together. Persons in the two lights are necessary to separate them.
- The reference and the other images come from the same video and the same day. A system usually has an older image.
- One person has glasses in a part of the images. Other persons are in the background of some videos: with much paint, a detector can find one of them. This image counts as not recognised.
- The new videos were larger. Each frame was reduced to the size of the first ones, 864 pixels on the long side.
- The paint is digital here too, and the coloured light does not change it. Real paint takes the colour of the light.

## The threshold in the Ghostyle Fuzzer report

The report of the Ghostyle Fuzzer has a choice of the threshold: the one of the measurement, 1% and 0.1%. It calculates the scores again from the saved distances. The first value is the one of the measurement. On the video of a person, read the other two as two stricter thresholds, not as false match rates. Read [Choose the match threshold](/docs/guides/localfuzzer-report.html#threshold).

## Limits

- **Generated faces.** They are more alike than real faces. With real persons, the same distance has a different false match rate, and the number of recognised images changes. Read [Seven real persons](#seven-real-persons).
- **Digital paint.** No person wore these patterns.
- **A small sample.** 24 identities and four poses. A small effect can be there and not show.
- **The clean face changes too.** The generator changes some properties of the face with the pose. This makes the clean distances larger than the pose alone, and a strict threshold misses more clean faces.
- **45 patterns for each model.** With 95% intervals, about one pattern of 45 can show an effect by chance. The small effects need another sample.
- **The same faces for two uses.** The 24 identities are also in the 98 of the thresholds. The `science` patterns were designed with 20 faces of the same set, and their report does not say which ones. The three `fuzz` Ghostyles were selected with face-api at 0.60.
- **One detector for each model.** The detector has its own threshold. This research did not change it.
- **No result for a real system.** Read [why a result is not a guarantee](/docs/understand/#limits).

## Not done

- The `natural-makeup` recipes at the three rates.
- The thresholds on real persons who give consent. A rate of 1% needs at least 15 persons, and 0.1% at least 46 persons, to have one false match in the set. A rate of 0.01% needs at least 142. A useful interval needs more.
- The same persons in normal light and in coloured light.
- The questions to the authors of the article with the threshold 0.42. The answer is necessary to compare it with the values of this report.

## Repeat the test

The code and the data are in `scripts-dev/research/match-threshold/`. `distances.json` has each distance of this report. With it, the first command makes the numbers and the tables again in some seconds, without a browser. The other commands measure again. They need the backend repository beside this one.

```bash
node scripts-dev/research/match-threshold/run.mjs analyse

node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface
node scripts-dev/research/match-threshold/run.mjs measure
node scripts-dev/research/match-threshold/run.mjs collect
node scripts-dev/research/match-threshold/run.mjs analyse
```

To repeat the comparison with videos of persons who give consent, one video for each person:

```bash
node scripts-dev/research/match-threshold/persons.mjs frames --videos <folder>
node scripts-dev/research/match-threshold/persons.mjs measure
node scripts-dev/research/match-threshold/persons.mjs analyse --patterns
node scripts-dev/research/match-threshold/persons.mjs delete
```

The frames and the distances go to the temporary folder of the computer, and `delete` removes them. The results are in the terminal only. With `--publish`, `analyse` also writes `results-persons.json`: use it only if each person gave consent to publish the results of the group.
