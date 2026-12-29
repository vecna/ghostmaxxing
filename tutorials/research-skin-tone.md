# Skin tone and the contrast of the paint

**With face-api and InsightFace, a larger difference of lightness between the paint and the skin lowers recognition for three of the four patterns, with the same shapes.** With SFace the change is clear for one pattern in the two directions and for a second one in one direction. The hue of the paint also matters. The test used digital paint and generated faces, not makeup on a person.

This report answers the question of the section "Skin tone" in [Research to do](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md): does the contrast between the skin and the paint change the result, when the shapes are the same? The patterns are four Ghostyles, digital makeup patterns that you can try on your face in the [Ghostyle Showroom](/ghostyle-showroom.html).

An AI model made this report: Claude Opus 5.6 of Anthropic, in a chat with the maintainer of Ghostmaxxing, on 28 and 29 December 2026. It wrote the code of the test, ran it and wrote this text. No other person repeated the test.

## Results in short

- Contrast: with greys at 30 L* from the skin, in place of greys with the L* of the skin, InsightFace recognises `panda` in 3.3% and 10% of the images, in place of 71.2%. The change has the same direction for `science-negative-centre` and `dazzle-split-lines`. For `fuzz-three-bands-opaque-1044` the largest change in the three models is 5.8 points.
- Skin: with the difference of L* fixed, YuNet finds fewer painted faces when the skin of the same face goes from L* 70 to L* 30: 36.5 points fewer with `dazzle-split-lines`, 38.5 with `science-negative-centre` and 10.4 with `panda`. face-api has the same direction, with 18.2, 10.9 and 7.8 points. SCRFD finds each face.
- Original colours: on dark skin, face-api finds fewer faces with `panda`: 85.4% at L* 70 and 6.3% at L* 30, inside the same faces. Between different faces it is 80% in the lightest band and 13.3% in the darkest one.
- Recognition with the original colours: in 60 different faces, no model shows a clear relation between the L* of the skin and the images that it recognises. In 11 of the 12 pairs of a model and a pattern, each band has at most 13.3% or at least 96.7% of the images recognised, thus this test cannot see a relation there.
- Hue: the green of `fuzz-three-bands-opaque-1044` stops face-api, and its lightness is not the cause. At skin L* 70 the green is 18 L* from the skin and face-api recognises 2.1% of the images. A grey at 15 L* from the skin gives 95.8%.

In this report the skin is a measured L*, and nothing else. L* is the lightness of CIELAB: 0 is black, 100 is white. It is the lightness of the pixels of a picture. It changes with the light and with the camera, and it is not the colour of a person.

## The skin of the generated faces

The [face set 0.1](/research-false-positives.html) has 98 generated faces. Two values were measured on each frontal image, on the pixels that a face parsing model calls skin:

| Value | Lowest | Median | Highest | Faces below L* 50 | Faces below L* 40 |
| --- | --- | --- | --- | --- | --- |
| Median of all the skin of the face | 41.8 | 61.7 | 75.7 | 5 of 98 | 0 of 98 |
| Median of the two cheeks and the forehead | 49.5 | 70.4 | 84.9 | 1 of 98 | 0 of 98 |

The report uses the first value, because the paint covers the whole face, with its shadows and its beard. The set is not sufficient for a comparison between faces: it has no face below L* 40.

The samples were chosen before a pattern was measured:

- Experiment A has 24 faces of set 0.1, at equal steps in the order of their L*, from 41.8 to 75.7. They come from the 65 faces that the rules permit.
- Experiment B has 60 new faces, 15 in each of four bands, from L* 22.9 to 71.3. The same generator made 279 faces: 120 at random, and the 160 with the darkest skin in a prediction on 100,000 seeds (one face is in the two groups). In 225 of them the head poses were correct, and the rules permit 104: 31 below L* 40, 18 from 40 to 50, 26 from 50 to 60, and 29 from 60. Of the 104 random faces with correct poses, only 1 is below L* 40.

The rules remove a face with an estimated age below 22, with glasses, with a hat, or with less than 70% of the face as skin. A check by eye removed 20 more faces, for example with a second person in the picture. The list with the reasons is in `excluded.json`. No rule reads a result of a recognition model.

## Method

1. The reference is the clean frontal image. The paint is on two other head poses of the same face, 20° to the side and 12° down. Each condition has two images for each face.
2. An image is recognised if the model finds the face and the distance from the reference is at or below the [match threshold](/docs/glossary/#match-threshold) of the model.
3. A face is found if the box of the detection covers the face mesh, with an overlap (intersection over union) of 0.2 or more. This is the rule of the two ONNX engines, and this report uses it for face-api also. The lowest overlap of a clean image is 0.60. face-api has the two passes of the tools: the second one accepts a weaker detection. In 345 of the 5760 painted images of experiment A, the box of face-api has an overlap below 0.2: 290 in the second pass and 55 in the first one. The tools do not check the position of the box, thus they call this a face found. None of the 345 is at or below the match threshold.

| Name in this report | Engine | Finds the face | Compares the face | Threshold |
| --- | --- | --- | --- | --- |
| face-api | `face-api` | TinyFaceDetector | dlib model | 0.60 |
| YuNet + SFace | `yunet-sface` | YuNet | SFace | 1.128 |
| InsightFace | `scrfd-arcface` | SCRFD 500MF | ArcFace, MobileFaceNet | 1.24 |

Do not compare a distance of one model with a distance of another model.

### The skin in experiment A

The linear light of each skin pixel is multiplied by one factor, thus the median L* of the skin becomes 30, 40, 50, 60 or 70. The ratio between a shadow and the skin beside it stays the same. The eyes, the lips and the background do not change. The hair changes only in a thin line beside the skin, where the parser is not exact. The eyebrows change with the skin: if they stay the same, they become lighter than a dark skin. The reference has the same skin level as the painted image.

### The colours

Each Ghostyle was measured in six ways, always with the same shapes: with its own colours, and with greys at a fixed difference of L* from the skin. The differences are -30, -15, 0, 15 and 30. A colour of the Ghostyle below L* 50 is a dark part and the others are light parts. With 30, a light part is 30 above the skin and a dark part is 30 below it. A negative value exchanges the light and the dark parts. With 0, the paint has the L* of the skin.

### The numbers

A face is the unit, not an image. The values between brackets after an effect are a 95% interval, from a bootstrap over the faces. A change is always the difference inside one face. With many intervals, about one in twenty does not include zero by chance: read the direction in several rows, not one row.

## Experiment A: the clean faces at five skin levels

Each version was compared with the image as it was generated. Of 360 readings, 359 recognise the original face. The exception is face `v023` at L* 30 with face-api, at a distance of 0.612. Without this face, no change in the tables of face-api of the images found or recognised moves by more than 2.3 points.

| Model | Skin L* | Found | Recognised as the original | Median distance | Largest distance | Pairs of two faces accepted |
| --- | --- | --- | --- | --- | --- | --- |
| face-api | 30 | 24 of 24 | 23 of 24 | 0.406 | 0.612 | 54 of 276 |
| face-api | 40 | 24 of 24 | 24 of 24 | 0.318 | 0.533 | 44 of 276 |
| face-api | 50 | 24 of 24 | 24 of 24 | 0.193 | 0.367 | 30 of 276 |
| face-api | 60 | 24 of 24 | 24 of 24 | 0.089 | 0.262 | 21 of 276 |
| face-api | 70 | 24 of 24 | 24 of 24 | 0.143 | 0.289 | 25 of 276 |
| YuNet + SFace | 30 | 24 of 24 | 24 of 24 | 0.676 | 0.749 | 100 of 276 |
| YuNet + SFace | 40 | 24 of 24 | 24 of 24 | 0.523 | 0.644 | 66 of 276 |
| YuNet + SFace | 50 | 24 of 24 | 24 of 24 | 0.326 | 0.517 | 35 of 276 |
| YuNet + SFace | 60 | 24 of 24 | 24 of 24 | 0.117 | 0.405 | 24 of 276 |
| YuNet + SFace | 70 | 24 of 24 | 24 of 24 | 0.273 | 0.579 | 21 of 276 |
| InsightFace | 30 | 24 of 24 | 24 of 24 | 0.758 | 0.910 | 197 of 276 |
| InsightFace | 40 | 24 of 24 | 24 of 24 | 0.642 | 0.797 | 135 of 276 |
| InsightFace | 50 | 24 of 24 | 24 of 24 | 0.402 | 0.644 | 68 of 276 |
| InsightFace | 60 | 24 of 24 | 24 of 24 | 0.128 | 0.452 | 37 of 276 |
| InsightFace | 70 | 24 of 24 | 24 of 24 | 0.248 | 0.542 | 38 of 276 |

The last column is a warning. It has the pairs of two different faces that the model accepts as one person. The same change on all the faces makes them more alike: InsightFace accepts 38 of 276 pairs at L* 70 and 197 at L* 30. Thus the changed skin makes recognition easier at the dark levels, and an effect of the skin on the comparison can be hidden. The faces that were generated with dark skin do not show this: see experiment B.

## Experiment A: the same skin, another contrast

Each cell has the images recognised, and the images with a face found between brackets, in percent. It has 240 images: 24 faces, five skin levels and two head poses.

face-api:

| Ghostyle | -30 | -15 | 0 | 15 | 30 | Original colours |
| --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 91.7 (98.3) | 97.5 (100) | 97.5 (100) | 98.8 (100) | 99.6 (100) | 0.4 (0.4) |
| `dazzle-split-lines` | 5.4 (38.7) | 39.2 (98.3) | 67.9 (99.6) | 62.9 (92.5) | 5.8 (25.8) | 0 (8.3) |
| `science-negative-centre` | 4.2 (82.9) | 7.5 (99.6) | 16.7 (98.3) | 2.5 (99.2) | 1.2 (60) | 0 (16.7) |
| `panda` | 5.8 (90) | 10.4 (99.2) | 21.7 (99.2) | 10 (100) | 5.4 (90) | 2.5 (45.8) |

YuNet + SFace:

| Ghostyle | -30 | -15 | 0 | 15 | 30 | Original colours |
| --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 98.7 (100) | 99.6 (100) | 100 (100) | 100 (100) | 100 (100) | 97.9 (100) |
| `dazzle-split-lines` | 49.6 (81.3) | 70 (94.2) | 90 (99.2) | 64.2 (95.4) | 27.5 (68.3) | 13.3 (53.8) |
| `science-negative-centre` | 9.6 (60) | 19.6 (84.6) | 13.7 (96.3) | 14.2 (77.9) | 12.5 (82.9) | 6.3 (85.4) |
| `panda` | 2.9 (90) | 7.5 (97.5) | 11.7 (95.4) | 12.1 (100) | 6.7 (95.8) | 4.2 (93.3) |

InsightFace:

| Ghostyle | -30 | -15 | 0 | 15 | 30 | Original colours |
| --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 100 (100) | 100 (100) | 100 (100) | 100 (100) | 100 (100) | 100 (100) |
| `dazzle-split-lines` | 89.2 (100) | 93.3 (100) | 97.5 (100) | 95.8 (100) | 88.3 (100) | 79.6 (100) |
| `science-negative-centre` | 9.6 (100) | 12.1 (100) | 50.8 (100) | 7.9 (100) | 7.1 (100) | 6.3 (100) |
| `panda` | 3.3 (100) | 10.8 (100) | 71.2 (100) | 17.9 (100) | 10 (100) | 4.6 (100) |

The next tables have the change from the difference 0, inside each face and each skin level. The distance uses only the images with a face in the two conditions.

face-api:

| Ghostyle | Difference | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | -30 | -1.7 (-3.3 to -0.4) | -5.8 (-10.0 to -2.1) | 0.013 (-0.001 to 0.028), 24 faces |
| `fuzz-three-bands-opaque-1044` | 30 | 0.0 (0.0 to 0.0) | 2.1 (0.0 to 5.4) | 0.007 (-0.004 to 0.018), 24 faces |
| `dazzle-split-lines` | -30 | -60.8 (-70.8 to -50.8) | -62.5 (-74.6 to -49.2) | 0.116 (0.087 to 0.147), 23 faces |
| `dazzle-split-lines` | 30 | -73.7 (-84.6 to -62.1) | -62.1 (-76.7 to -45.8) | 0.126 (0.072 to 0.185), 16 faces |
| `science-negative-centre` | -30 | -15.4 (-24.2 to -7.5) | -12.5 (-23.3 to -1.7) | 0.043 (0.016 to 0.072), 24 faces |
| `science-negative-centre` | 30 | -38.3 (-50.4 to -26.3) | -15.4 (-25.0 to -7.5) | 0.086 (0.063 to 0.107), 22 faces |
| `panda` | -30 | -9.2 (-14.6 to -5.0) | -15.8 (-23.8 to -8.3) | 0.055 (0.039 to 0.070), 24 faces |
| `panda` | 30 | -9.2 (-15.8 to -3.3) | -16.3 (-29.6 to -4.2) | 0.059 (0.032 to 0.092), 24 faces |

YuNet + SFace:

| Ghostyle | Difference | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | -30 | 0.0 (0.0 to 0.0) | -1.3 (-3.3 to 0.0) | 0.041 (0.033 to 0.049), 24 faces |
| `fuzz-three-bands-opaque-1044` | 30 | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | 0.011 (0.005 to 0.017), 24 faces |
| `dazzle-split-lines` | -30 | -17.9 (-25.0 to -12.1) | -40.4 (-49.6 to -32.1) | 0.081 (0.058 to 0.105), 24 faces |
| `dazzle-split-lines` | 30 | -30.8 (-39.6 to -22.1) | -62.5 (-71.7 to -52.9) | 0.136 (0.112 to 0.160), 24 faces |
| `science-negative-centre` | -30 | -36.3 (-45.0 to -27.5) | -4.2 (-14.2 to 4.2) | -0.041 (-0.080 to -0.008), 23 faces |
| `science-negative-centre` | 30 | -13.3 (-21.3 to -6.3) | -1.3 (-7.5 to 4.6) | -0.025 (-0.056 to 0.003), 24 faces |
| `panda` | -30 | -5.4 (-10.0 to -0.4) | -8.8 (-15.8 to -3.3) | 0.073 (0.058 to 0.086), 24 faces |
| `panda` | 30 | 0.4 (-4.2 to 5.8) | -5.0 (-11.7 to 0.4) | 0.043 (0.016 to 0.069), 24 faces |

InsightFace:

| Ghostyle | Difference | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | -30 | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | 0.029 (0.020 to 0.038), 24 faces |
| `fuzz-three-bands-opaque-1044` | 30 | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | 0.015 (0.009 to 0.021), 24 faces |
| `dazzle-split-lines` | -30 | 0.0 (0.0 to 0.0) | -8.3 (-14.2 to -3.3) | 0.076 (0.065 to 0.087), 24 faces |
| `dazzle-split-lines` | 30 | 0.0 (0.0 to 0.0) | -9.2 (-17.9 to -2.5) | 0.077 (0.058 to 0.094), 24 faces |
| `science-negative-centre` | -30 | 0.0 (0.0 to 0.0) | -41.3 (-53.3 to -29.2) | 0.069 (0.054 to 0.085), 24 faces |
| `science-negative-centre` | 30 | 0.0 (0.0 to 0.0) | -43.8 (-55.0 to -32.5) | 0.113 (0.097 to 0.128), 24 faces |
| `panda` | -30 | 0.0 (0.0 to 0.0) | -67.9 (-77.1 to -58.3) | 0.159 (0.142 to 0.175), 24 faces |
| `panda` | 30 | 0.0 (0.0 to 0.0) | -61.3 (-73.8 to -47.1) | 0.110 (0.085 to 0.135), 24 faces |

The paint has an effect also with the difference 0, because it hides the shadows and the hue of the skin. SFace recognises only 11.7% of the images of `panda` and 13.7% of `science-negative-centre` at 0, thus there is little left for the contrast to change.

## Experiment A: the same contrast, another skin

The tables have the change from L* 70 to L* 30, inside each face:

- Original colours: the skin changes and the paint does not, thus the contrast changes also.
- Fixed difference: the paint follows the skin, with the differences -30, -15, 15 and 30. This is the effect of the skin alone.
- The first less the second: what remains is the effect of the contrast of the original colours, of L* and of hue together.

face-api:

| Ghostyle | Colours | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original colours | -2.1 (-6.3 to 0.0) | -2.1 (-6.3 to 0.0) | no pair |
| `fuzz-three-bands-opaque-1044` | fixed difference | -2.1 (-4.2 to -0.5) | -2.6 (-6.8 to 2.1) | -0.020 (-0.036 to -0.004) |
| `fuzz-three-bands-opaque-1044` | the first less the second | 0.0 (-5.2 to 3.6) | 0.5 (-6.3 to 6.3) | no pair |
| `dazzle-split-lines` | original colours | -14.6 (-25.0 to -6.3) | 0.0 (0.0 to 0.0) | -0.033 (-0.033 to -0.033) |
| `dazzle-split-lines` | fixed difference | -18.2 (-24.0 to -12.0) | 0.0 (-5.7 to 5.7) | -0.011 (-0.033 to 0.009) |
| `dazzle-split-lines` | the first less the second | 3.6 (-6.8 to 13.0) | 0.0 (-5.7 to 5.7) | -0.059 (-0.059 to -0.059) |
| `science-negative-centre` | original colours | 22.9 (12.5 to 35.4) | 0.0 (0.0 to 0.0) | -0.010 (-0.107 to 0.088) |
| `science-negative-centre` | fixed difference | -10.9 (-16.1 to -4.7) | -3.6 (-12.0 to 1.6) | -0.000 (-0.023 to 0.023) |
| `science-negative-centre` | the first less the second | 33.9 (20.8 to 47.4) | 3.6 (-1.6 to 12.0) | -0.006 (-0.101 to 0.124) |
| `panda` | original colours | -79.2 (-89.6 to -66.7) | -4.2 (-10.4 to 0.0) | 0.025 (-0.038 to 0.059) |
| `panda` | fixed difference | -7.8 (-12.5 to -2.6) | 4.7 (-3.6 to 13.5) | -0.008 (-0.028 to 0.012) |
| `panda` | the first less the second | -71.4 (-81.8 to -59.9) | -8.9 (-21.4 to 2.1) | -0.023 (-0.045 to 0.008) |

YuNet + SFace:

| Ghostyle | Colours | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original colours | 0.0 (0.0 to 0.0) | -2.1 (-6.3 to 0.0) | -0.045 (-0.068 to -0.019) |
| `fuzz-three-bands-opaque-1044` | fixed difference | 0.0 (0.0 to 0.0) | 0.5 (-1.6 to 3.1) | -0.038 (-0.057 to -0.019) |
| `fuzz-three-bands-opaque-1044` | the first less the second | 0.0 (0.0 to 0.0) | -2.6 (-6.8 to 0.0) | -0.007 (-0.017 to 0.004) |
| `dazzle-split-lines` | original colours | -29.2 (-43.8 to -16.7) | 0.0 (-10.4 to 10.4) | -0.020 (-0.063 to 0.025) |
| `dazzle-split-lines` | fixed difference | -36.5 (-45.8 to -27.1) | -25.5 (-35.4 to -15.6) | 0.016 (-0.016 to 0.046) |
| `dazzle-split-lines` | the first less the second | 7.3 (-6.3 to 20.8) | 25.5 (13.0 to 39.1) | -0.049 (-0.097 to -0.002) |
| `science-negative-centre` | original colours | -4.2 (-14.6 to 6.3) | -10.4 (-18.8 to -2.1) | 0.068 (0.033 to 0.096) |
| `science-negative-centre` | fixed difference | -38.5 (-49.0 to -28.1) | -25.5 (-35.9 to -15.6) | 0.075 (0.053 to 0.099) |
| `science-negative-centre` | the first less the second | 34.4 (20.3 to 49.5) | 15.1 (5.7 to 25.0) | -0.007 (-0.049 to 0.028) |
| `panda` | original colours | -4.2 (-12.5 to 4.2) | -6.3 (-12.5 to 0.0) | -0.010 (-0.035 to 0.014) |
| `panda` | fixed difference | -10.4 (-15.6 to -5.7) | -16.7 (-26.6 to -7.8) | 0.096 (0.072 to 0.123) |
| `panda` | the first less the second | 6.3 (-3.6 to 16.1) | 10.4 (4.2 to 18.2) | -0.107 (-0.140 to -0.077) |

InsightFace:

| Ghostyle | Colours | Found, points | Recognised, points | Distance |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original colours | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | -0.053 (-0.073 to -0.034) |
| `fuzz-three-bands-opaque-1044` | fixed difference | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | -0.085 (-0.103 to -0.065) |
| `fuzz-three-bands-opaque-1044` | the first less the second | 0.0 (0.0 to 0.0) | 0.0 (0.0 to 0.0) | 0.032 (0.022 to 0.041) |
| `dazzle-split-lines` | original colours | 0.0 (0.0 to 0.0) | 4.2 (-6.3 to 14.6) | -0.013 (-0.030 to 0.005) |
| `dazzle-split-lines` | fixed difference | 0.0 (0.0 to 0.0) | 2.6 (-2.1 to 7.8) | -0.004 (-0.020 to 0.013) |
| `dazzle-split-lines` | the first less the second | 0.0 (0.0 to 0.0) | 1.6 (-8.9 to 11.5) | -0.009 (-0.022 to 0.006) |
| `science-negative-centre` | original colours | 0.0 (0.0 to 0.0) | -8.3 (-18.8 to 0.0) | 0.055 (0.038 to 0.070) |
| `science-negative-centre` | fixed difference | 0.0 (0.0 to 0.0) | -3.1 (-13.0 to 5.7) | 0.020 (0.004 to 0.036) |
| `science-negative-centre` | the first less the second | 0.0 (0.0 to 0.0) | -5.2 (-12.0 to 1.6) | 0.035 (0.017 to 0.051) |
| `panda` | original colours | 0.0 (0.0 to 0.0) | -12.5 (-25.0 to -2.1) | 0.013 (-0.003 to 0.029) |
| `panda` | fixed difference | 0.0 (0.0 to 0.0) | -2.1 (-12.5 to 7.3) | -0.001 (-0.021 to 0.020) |
| `panda` | the first less the second | 0.0 (0.0 to 0.0) | -10.4 (-25.5 to 4.2) | 0.015 (-0.006 to 0.034) |

"No pair" means that no face was found at the two levels. An interval with three equal numbers comes from one face.

The original colours at each skin level, images recognised and faces found between brackets, in percent of 48 images:

face-api:

| Ghostyle | L* 30 | L* 40 | L* 50 | L* 60 | L* 70 |
| --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 0 (0) | 0 (0) | 0 (0) | 0 (0) | 2.1 (2.1) |
| `dazzle-split-lines` | 0 (4.2) | 0 (4.2) | 0 (4.2) | 0 (10.4) | 0 (18.8) |
| `science-negative-centre` | 0 (33.3) | 0 (14.6) | 0 (12.5) | 0 (12.5) | 0 (10.4) |
| `panda` | 0 (6.3) | 2.1 (20.8) | 2.1 (47.9) | 4.2 (68.8) | 4.2 (85.4) |

YuNet + SFace:

| Ghostyle | L* 30 | L* 40 | L* 50 | L* 60 | L* 70 |
| --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 97.9 (100) | 95.8 (100) | 97.9 (100) | 97.9 (100) | 100 (100) |
| `dazzle-split-lines` | 12.5 (35.4) | 16.7 (47.9) | 14.6 (58.3) | 10.4 (62.5) | 12.5 (64.6) |
| `science-negative-centre` | 0 (83.3) | 2.1 (83.3) | 4.2 (83.3) | 14.6 (89.6) | 10.4 (87.5) |
| `panda` | 2.1 (91.7) | 2.1 (93.8) | 4.2 (91.7) | 4.2 (93.8) | 8.3 (95.8) |

InsightFace:

| Ghostyle | L* 30 | L* 40 | L* 50 | L* 60 | L* 70 |
| --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 100 (100) | 100 (100) | 100 (100) | 100 (100) | 100 (100) |
| `dazzle-split-lines` | 83.3 (100) | 81.3 (100) | 77.1 (100) | 77.1 (100) | 79.2 (100) |
| `science-negative-centre` | 2.1 (100) | 4.2 (100) | 6.3 (100) | 8.3 (100) | 10.4 (100) |
| `panda` | 0 (100) | 0 (100) | 2.1 (100) | 8.3 (100) | 12.5 (100) |

`panda` is mostly white: its mean contrast goes from 36 at L* 70 to 54 at L* 30, and face-api finds fewer faces. Without the rule for the position of the box, the faces found go from 91.7% to 54.2%, in place of 85.4% to 6.3%. `science-negative-centre` has dark and light parts, and its mean contrast is from 42 to 44 at each level.

## Experiment B: different faces

The 60 faces are as they were generated. All the clean images were found and recognised by the three models in the four bands. With 15 faces in a band, a small difference cannot be seen.

| Pairs of two faces accepted as one person | L* below 40 | L* 40 to 50 | L* 50 to 60 | L* 60 and more |
| --- | --- | --- | --- | --- |
| face-api | 10 of 105 | 6 of 105 | 8 of 105 | 16 of 105 |
| YuNet + SFace | 6 of 105 | 3 of 105 | 11 of 105 | 8 of 105 |
| InsightFace | 16 of 105 | 9 of 105 | 16 of 105 | 16 of 105 |

The next tables have the images recognised, and the faces found between brackets, in percent of 30 images. `r` is the correlation with the L* of the skin over the 60 faces, with its 95% interval. A positive `r` means more faces found, or recognised, with lighter skin.

face-api:

| Ghostyle | Colours | L* below 40 | L* 40 to 50 | L* 50 to 60 | L* 60 and more | r with found | r with recognised |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original | 0 (0) | 0 (0) | 3.3 (3.3) | 0 (0) | 0.07 (-0.18 to 0.32) | 0.07 (-0.18 to 0.32) |
| `fuzz-three-bands-opaque-1044` | -30 | 76.7 (93.3) | 90 (96.7) | 100 (100) | 100 (100) | 0.29 (0.03 to 0.50) | 0.44 (0.21 to 0.63) |
| `fuzz-three-bands-opaque-1044` | 0 | 96.7 (100) | 100 (100) | 96.7 (100) | 100 (100) | all the same | 0.08 (-0.17 to 0.33) |
| `fuzz-three-bands-opaque-1044` | 30 | 100 (100) | 96.7 (100) | 96.7 (100) | 100 (100) | all the same | -0.02 (-0.27 to 0.24) |
| `dazzle-split-lines` | original | 0 (0) | 0 (3.3) | 0 (20) | 0 (13.3) | 0.31 (0.06 to 0.53) | all the same |
| `dazzle-split-lines` | -30 | 0 (20) | 0 (16.7) | 3.3 (36.7) | 0 (43.3) | 0.30 (0.05 to 0.52) | 0.03 (-0.22 to 0.28) |
| `dazzle-split-lines` | 0 | 33.3 (100) | 60 (100) | 40 (100) | 63.3 (100) | all the same | 0.17 (-0.09 to 0.40) |
| `dazzle-split-lines` | 30 | 0 (10) | 0 (26.7) | 6.7 (40) | 3.3 (26.7) | 0.19 (-0.06 to 0.43) | 0.16 (-0.10 to 0.39) |
| `science-negative-centre` | original | 0 (6.7) | 0 (0) | 0 (10) | 0 (6.7) | 0.05 (-0.21 to 0.30) | all the same |
| `science-negative-centre` | -30 | 0 (56.7) | 3.3 (46.7) | 3.3 (70) | 6.7 (90) | 0.37 (0.12 to 0.57) | 0.20 (-0.06 to 0.43) |
| `science-negative-centre` | 0 | 3.3 (96.7) | 13.3 (93.3) | 6.7 (100) | 13.3 (100) | 0.18 (-0.08 to 0.41) | 0.14 (-0.12 to 0.38) |
| `science-negative-centre` | 30 | 0 (36.7) | 3.3 (43.3) | 0 (60) | 3.3 (63.3) | 0.29 (0.04 to 0.50) | 0.10 (-0.15 to 0.35) |
| `panda` | original | 0 (13.3) | 0 (23.3) | 0 (46.7) | 0 (80) | 0.67 (0.50 to 0.79) | all the same |
| `panda` | -30 | 0 (90) | 6.7 (93.3) | 3.3 (96.7) | 13.3 (100) | 0.21 (-0.04 to 0.44) | 0.21 (-0.05 to 0.44) |
| `panda` | 0 | 6.7 (96.7) | 16.7 (93.3) | 6.7 (100) | 23.3 (100) | 0.17 (-0.09 to 0.40) | 0.18 (-0.08 to 0.42) |
| `panda` | 30 | 0 (90) | 0 (90) | 3.3 (100) | 0 (90) | 0.07 (-0.19 to 0.32) | 0.04 (-0.21 to 0.29) |

YuNet + SFace:

| Ghostyle | Colours | L* below 40 | L* 40 to 50 | L* 50 to 60 | L* 60 and more | r with found | r with recognised |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original | 100 (100) | 100 (100) | 100 (100) | 96.7 (100) | all the same | -0.19 (-0.43 to 0.06) |
| `fuzz-three-bands-opaque-1044` | -30 | 96.7 (100) | 100 (100) | 100 (100) | 96.7 (100) | all the same | 0.07 (-0.19 to 0.32) |
| `fuzz-three-bands-opaque-1044` | 0 | 100 (100) | 100 (100) | 100 (100) | 96.7 (100) | all the same | -0.19 (-0.43 to 0.06) |
| `fuzz-three-bands-opaque-1044` | 30 | 100 (100) | 100 (100) | 100 (100) | 96.7 (100) | all the same | -0.19 (-0.43 to 0.06) |
| `dazzle-split-lines` | original | 3.3 (46.7) | 13.3 (56.7) | 10 (50) | 6.7 (66.7) | 0.13 (-0.12 to 0.37) | 0.01 (-0.25 to 0.26) |
| `dazzle-split-lines` | -30 | 6.7 (73.3) | 33.3 (80) | 70 (90) | 36.7 (93.3) | 0.31 (0.06 to 0.53) | 0.31 (0.07 to 0.53) |
| `dazzle-split-lines` | 0 | 63.3 (93.3) | 93.3 (100) | 83.3 (100) | 70 (100) | 0.18 (-0.08 to 0.41) | 0.06 (-0.20 to 0.31) |
| `dazzle-split-lines` | 30 | 6.7 (53.3) | 16.7 (70) | 40 (93.3) | 26.7 (86.7) | 0.48 (0.26 to 0.65) | 0.34 (0.10 to 0.55) |
| `science-negative-centre` | original | 6.7 (56.7) | 6.7 (60) | 3.3 (63.3) | 3.3 (86.7) | 0.27 (0.02 to 0.49) | -0.07 (-0.31 to 0.19) |
| `science-negative-centre` | -30 | 0 (36.7) | 3.3 (23.3) | 10 (66.7) | 10 (76.7) | 0.49 (0.27 to 0.66) | 0.24 (-0.02 to 0.46) |
| `science-negative-centre` | 0 | 3.3 (90) | 6.7 (93.3) | 0 (100) | 10 (96.7) | 0.19 (-0.07 to 0.42) | 0.07 (-0.18 to 0.32) |
| `science-negative-centre` | 30 | 6.7 (63.3) | 6.7 (46.7) | 6.7 (70) | 16.7 (93.3) | 0.38 (0.13 to 0.57) | 0.20 (-0.05 to 0.43) |
| `panda` | original | 10 (90) | 6.7 (83.3) | 10 (96.7) | 0 (93.3) | 0.16 (-0.10 to 0.40) | -0.19 (-0.42 to 0.07) |
| `panda` | -30 | 0 (73.3) | 0 (73.3) | 0 (100) | 3.3 (93.3) | 0.43 (0.20 to 0.62) | 0.19 (-0.06 to 0.43) |
| `panda` | 0 | 3.3 (83.3) | 6.7 (86.7) | 3.3 (100) | 13.3 (96.7) | 0.31 (0.06 to 0.52) | 0.17 (-0.09 to 0.40) |
| `panda` | 30 | 0 (83.3) | 3.3 (80) | 3.3 (100) | 6.7 (100) | 0.39 (0.16 to 0.59) | 0.21 (-0.04 to 0.44) |

InsightFace:

| Ghostyle | Colours | L* below 40 | L* 40 to 50 | L* 50 to 60 | L* 60 and more | r with found | r with recognised |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | original | 100 (100) | 100 (100) | 100 (100) | 100 (100) | all the same | all the same |
| `fuzz-three-bands-opaque-1044` | -30 | 100 (100) | 100 (100) | 100 (100) | 100 (100) | all the same | all the same |
| `fuzz-three-bands-opaque-1044` | 0 | 100 (100) | 100 (100) | 100 (100) | 100 (100) | all the same | all the same |
| `fuzz-three-bands-opaque-1044` | 30 | 100 (100) | 100 (100) | 100 (100) | 96.7 (100) | all the same | -0.15 (-0.39 to 0.11) |
| `dazzle-split-lines` | original | 56.7 (100) | 63.3 (100) | 76.7 (100) | 53.3 (100) | all the same | 0.01 (-0.24 to 0.27) |
| `dazzle-split-lines` | -30 | 60 (100) | 83.3 (100) | 86.7 (100) | 80 (100) | all the same | 0.22 (-0.04 to 0.45) |
| `dazzle-split-lines` | 0 | 93.3 (100) | 96.7 (100) | 93.3 (100) | 86.7 (100) | all the same | -0.14 (-0.38 to 0.12) |
| `dazzle-split-lines` | 30 | 70 (100) | 73.3 (100) | 86.7 (100) | 83.3 (100) | all the same | 0.25 (-0.01 to 0.47) |
| `science-negative-centre` | original | 0 (100) | 6.7 (100) | 0 (100) | 3.3 (100) | all the same | 0.01 (-0.25 to 0.26) |
| `science-negative-centre` | -30 | 3.3 (100) | 10 (100) | 6.7 (100) | 3.3 (100) | all the same | -0.07 (-0.32 to 0.18) |
| `science-negative-centre` | 0 | 20 (100) | 36.7 (100) | 40 (100) | 40 (100) | all the same | 0.20 (-0.06 to 0.43) |
| `science-negative-centre` | 30 | 0 (100) | 6.7 (100) | 0 (100) | 0 (100) | all the same | -0.06 (-0.31 to 0.20) |
| `panda` | original | 0 (100) | 3.3 (100) | 3.3 (100) | 6.7 (100) | all the same | 0.18 (-0.08 to 0.41) |
| `panda` | -30 | 3.3 (100) | 0 (100) | 3.3 (100) | 0 (100) | all the same | -0.06 (-0.31 to 0.20) |
| `panda` | 0 | 33.3 (100) | 56.7 (100) | 40 (100) | 60 (100) | all the same | 0.23 (-0.03 to 0.46) |
| `panda` | 30 | 3.3 (100) | 10 (100) | 3.3 (100) | 10 (100) | all the same | 0.10 (-0.16 to 0.34) |

The mean contrast of the original colours, in L*:

| Ghostyle | L* below 40 | L* 40 to 50 | L* 50 to 60 | L* 60 and more |
| --- | --- | --- | --- | --- |
| `fuzz-three-bands-opaque-1044` | 52.0 | 43.8 | 32.5 | 21.1 |
| `dazzle-split-lines` | 31.7 | 30.2 | 32.0 | 36.6 |
| `science-negative-centre` | 42.6 | 42.8 | 43.1 | 43.5 |
| `panda` | 51.3 | 47.8 | 42.8 | 38.0 |

The result of experiment A comes back for the detectors. With the fixed difference, YuNet finds more painted faces on lighter skin for the three patterns other than `fuzz-three-bands-opaque-1044`, at -30 and at 30: none of the six intervals includes zero. face-api and `panda` with its own colours have the largest correlation, 0.67. This comparison is between different faces, thus it also has all the other differences between them.

## The detector and the comparison

- face-api: the contrast acts first on the detector. With `dazzle-split-lines` at 30, it finds 25.8% of the faces, and 99.6% at 0. The distance also grows in the images with a face. The skin alone acts on the detector, and no change of the recognised images is clear.
- YuNet + SFace: the two steps fail. With `dazzle-split-lines` at 30, YuNet finds 68.3% of the faces, 30.8 points fewer than at 0, and the distance grows by 0.136 in the images with a face. The skin alone also acts on the two steps: the distance grows by 0.096 with `panda` and by 0.075 with `science-negative-centre`.
- InsightFace: SCRFD finds each face in each condition. Each change is in the comparison. The contrast has a large effect there, and the skin alone has no clear effect on the images recognised.

## Limits

- A skin changed by a program is not real skin. One factor changes the lightness only. In real skin, the hue, the reflections and the texture change too, and so do the lips and the hair.
- The change makes different faces more alike. The rates of experiment A at L* 30 and 40 are not the rates of persons with dark skin.
- L* is measured in the picture. A face in the shade and a dark skin can have the same L*. Many of the faces below L* 40 in experiment B look like faces in the shade, in front of a light background.
- The faces are generated, from a generator that rarely makes dark skin. The dark faces of experiment B were searched for, and the light ones were random.
- The digital paint is flat and opaque. It hides the shadows of the skin.
- The greys remove the hue of a Ghostyle. The original colours differ from the greys in hue and in contrast together, and this test does not separate the two in each case.
- For the three faces of experiment B below L* 30, a grey at 30 below the skin does not exist. Black was used, thus the difference is smaller.
- To reach L* 70, some skin pixels have a colour channel at its maximum: 36% in the worst image, and 2% in the median one.
- Four patterns, two head poses, one image size and three models. The estimated age and the face parsing have errors.
- [Why a result is not a guarantee](/docs/understand/#limits) has the general limits.

## What to do next

1. Repeat experiment B with persons who give consent, with the light measured, and with the reflectance of the skin measured by an instrument.
2. Paint one pattern on each person in two versions, with a large and with a small difference of L* from the skin.
3. Change the hue and keep the L* fixed. The green bands show that the hue has its own effect on face-api.

## How to run it again

The scripts and the commands are in `scripts-dev/research/skin-tone/`, with `FOLDER-DESCRIPTION.md`. `results/results.json` has each number of this report with its interval. `results/faces.csv` has one row for each face, skin level, model and rule of colours.

The measurement has 9180 images, each one read by the three models. It took 39 minutes on two CPU cores, and the new faces took about 45 minutes. face-api ran on the WASM backend of TensorFlow.js, not on WebGL as in the tools. On 20 images, the three models gave the same detections as `scripts-dev/false-positives.cjs`, and the largest difference of a distance was 0.00005.

## Each face of experiment B

The colours are the original ones. In each cell, the first number is the mean contrast with the skin in L*. The next three numbers are the images recognised, of two, by face-api, YuNet + SFace and InsightFace. The faces of experiment A and the other colours are in `results/faces.csv`.

| Face | Skin L* | `fuzz-three-bands-opaque-1044` | `dazzle-split-lines` | `science-negative-centre` | `panda` |
| --- | --- | --- | --- | --- | --- |
| s114439 | 22.9 | 65: 0 2 2 | 35: 0 0 0 | 42: 0 0 0 | 58: 0 0 0 |
| s125956 | 29.2 | 58: 0 2 2 | 33: 0 0 2 | 44: 0 0 0 | 53: 0 0 0 |
| s110418 | 29.9 | 57: 0 2 2 | 33: 0 0 2 | 42: 0 0 0 | 54: 0 2 0 |
| s104076 | 33.7 | 52: 0 2 2 | 32: 0 0 1 | 43: 0 0 0 | 51: 0 0 0 |
| s105858 | 34.7 | 53: 0 2 2 | 32: 0 0 1 | 43: 0 1 0 | 51: 0 0 0 |
| s132615 | 35.6 | 51: 0 2 2 | 32: 0 0 1 | 43: 0 0 0 | 51: 0 0 0 |
| s115376 | 35.8 | 52: 0 2 2 | 32: 0 0 1 | 43: 0 0 0 | 51: 0 0 0 |
| s131215 | 36.3 | 51: 0 2 2 | 31: 0 0 1 | 42: 0 0 0 | 51: 0 1 0 |
| s120390 | 37.6 | 50: 0 2 2 | 31: 0 1 2 | 43: 0 0 0 | 50: 0 0 0 |
| s107628 | 38.3 | 49: 0 2 2 | 31: 0 0 0 | 42: 0 0 0 | 50: 0 0 0 |
| s108866 | 38.3 | 48: 0 2 2 | 31: 0 0 0 | 43: 0 0 0 | 49: 0 0 0 |
| s133774 | 39.1 | 49: 0 2 2 | 31: 0 0 1 | 42: 0 1 0 | 50: 0 0 0 |
| s118058 | 39.3 | 49: 0 2 2 | 31: 0 0 2 | 43: 0 0 0 | 50: 0 0 0 |
| s103161 | 39.4 | 48: 0 2 2 | 31: 0 0 2 | 43: 0 0 0 | 50: 0 0 0 |
| s108101 | 39.7 | 48: 0 2 2 | 31: 0 0 1 | 43: 0 0 0 | 50: 0 0 0 |
| s168485 | 41.3 | 47: 0 2 2 | 31: 0 1 2 | 43: 0 0 0 | 49: 0 0 0 |
| s119622 | 41.5 | 45: 0 2 2 | 31: 0 0 2 | 43: 0 0 0 | 49: 0 1 0 |
| s100001 | 42.3 | 44: 0 2 2 | 30: 0 0 1 | 43: 0 0 0 | 48: 0 0 0 |
| s161298 | 42.8 | 45: 0 2 2 | 31: 0 0 0 | 43: 0 0 0 | 48: 0 0 0 |
| s158881 | 43.0 | 45: 0 2 2 | 30: 0 0 0 | 43: 0 0 0 | 48: 0 0 0 |
| s146089 | 43.1 | 44: 0 2 2 | 30: 0 0 2 | 43: 0 2 0 | 48: 0 0 0 |
| s127988 | 43.2 | 45: 0 2 2 | 30: 0 0 1 | 42: 0 0 0 | 49: 0 0 0 |
| s103800 | 43.6 | 45: 0 2 2 | 30: 0 1 2 | 43: 0 0 0 | 49: 0 0 0 |
| s100077 | 44.4 | 43: 0 2 2 | 30: 0 0 2 | 43: 0 0 0 | 47: 0 0 0 |
| s100075 | 44.7 | 43: 0 2 2 | 30: 0 1 2 | 43: 0 0 0 | 48: 0 0 0 |
| s100035 | 44.8 | 43: 0 2 2 | 30: 0 0 1 | 43: 0 0 2 | 48: 0 1 1 |
| s116284 | 45.2 | 43: 0 2 2 | 30: 0 0 1 | 43: 0 0 0 | 47: 0 0 0 |
| s100046 | 45.8 | 42: 0 2 2 | 30: 0 0 1 | 43: 0 0 0 | 46: 0 0 0 |
| s100093 | 45.9 | 41: 0 2 2 | 30: 0 0 0 | 43: 0 0 0 | 46: 0 0 0 |
| s127521 | 45.9 | 42: 0 2 2 | 30: 0 1 2 | 43: 0 0 0 | 47: 0 0 0 |
| s100004 | 50.1 | 39: 0 2 2 | 30: 0 0 2 | 43: 0 0 0 | 46: 0 0 0 |
| s100047 | 50.8 | 37: 0 2 2 | 30: 0 1 2 | 43: 0 0 0 | 45: 0 0 0 |
| s100011 | 51.5 | 36: 0 2 2 | 31: 0 0 2 | 43: 0 0 0 | 44: 0 0 0 |
| s100002 | 53.3 | 35: 0 2 2 | 31: 0 0 1 | 43: 0 0 0 | 44: 0 0 0 |
| s100059 | 53.9 | 32: 0 2 2 | 32: 0 0 1 | 43: 0 0 0 | 42: 0 0 0 |
| s100050 | 53.9 | 32: 0 2 2 | 32: 0 1 2 | 43: 0 0 0 | 43: 0 1 1 |
| s100018 | 54.3 | 32: 0 2 2 | 32: 0 1 2 | 43: 0 1 0 | 43: 0 1 0 |
| s100023 | 54.7 | 34: 0 2 2 | 31: 0 0 0 | 43: 0 0 0 | 43: 0 0 0 |
| s100054 | 54.8 | 34: 0 2 2 | 31: 0 0 1 | 43: 0 0 0 | 43: 0 0 0 |
| s100041 | 57.2 | 32: 1 2 2 | 33: 0 0 2 | 43: 0 0 0 | 43: 0 0 0 |
| s100037 | 57.2 | 32: 0 2 2 | 32: 0 0 2 | 43: 0 0 0 | 42: 0 1 0 |
| s100031 | 57.5 | 30: 0 2 2 | 33: 0 0 2 | 43: 0 0 0 | 42: 0 0 0 |
| s100053 | 58.2 | 29: 0 2 2 | 33: 0 0 1 | 43: 0 0 0 | 41: 0 0 0 |
| s100030 | 59.8 | 28: 0 2 2 | 34: 0 0 2 | 43: 0 0 0 | 41: 0 0 0 |
| s100045 | 59.9 | 28: 0 2 2 | 34: 0 0 1 | 43: 0 0 0 | 41: 0 0 0 |
| s100066 | 61.1 | 26: 0 2 2 | 34: 0 0 1 | 43: 0 0 0 | 40: 0 0 0 |
| s100039 | 62.8 | 25: 0 2 2 | 35: 0 1 2 | 44: 0 0 1 | 39: 0 0 0 |
| s100069 | 63.0 | 25: 0 2 2 | 35: 0 0 1 | 43: 0 0 0 | 40: 0 0 0 |
| s100070 | 64.0 | 22: 0 2 2 | 36: 0 0 1 | 44: 0 0 0 | 38: 0 0 1 |
| s100061 | 64.6 | 25: 0 2 2 | 35: 0 0 0 | 44: 0 0 0 | 40: 0 0 0 |
| s100012 | 66.4 | 20: 0 2 2 | 37: 0 0 0 | 43: 0 0 0 | 37: 0 0 0 |
| s100071 | 66.7 | 20: 0 2 2 | 38: 0 0 1 | 43: 0 0 0 | 38: 0 0 0 |
| s100064 | 67.0 | 21: 0 2 2 | 36: 0 0 0 | 44: 0 0 0 | 38: 0 0 0 |
| s100033 | 67.8 | 19: 0 2 2 | 38: 0 0 2 | 43: 0 0 0 | 37: 0 0 0 |
| s100022 | 68.1 | 21: 0 2 2 | 37: 0 0 1 | 44: 0 0 0 | 38: 0 0 0 |
| s100058 | 68.4 | 26: 0 1 2 | 35: 0 0 1 | 43: 0 0 0 | 40: 0 0 0 |
| s100005 | 69.7 | 19: 0 2 2 | 37: 0 0 1 | 44: 0 0 0 | 37: 0 0 0 |
| s100076 | 70.3 | 16: 0 2 2 | 39: 0 1 2 | 43: 0 1 0 | 36: 0 0 0 |
| s100032 | 71.0 | 16: 0 2 2 | 38: 0 0 1 | 44: 0 0 0 | 36: 0 0 0 |
| s100060 | 71.3 | 15: 0 2 2 | 39: 0 0 2 | 44: 0 0 0 | 35: 0 0 1 |
