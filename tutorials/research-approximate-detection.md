# The approximate detection: is the face on the face?

**Only 36% of the faces that the approximate detection finds on the painted test images are on the face.** The other ones are an eye, a mouth, the hair or the background.

The tools look for a face with a score threshold of 0.5: this is the standard detection. When it finds no face, some tools try again with a threshold of 0.1: this is the approximate detection. Nobody had checked where the faces of the second try are. This report answers two questions of [Research to do](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-to-be-done.md): which score threshold to use, and which overlap with the MediaPipe landmarks accepts a face.

Claude Opus 5.6 of Anthropic wrote the code, ran it on 28 and 29 December 2026 and wrote this text, in a chat with the maintainer of Ghostmaxxing. No other person repeated the test.

## Proposal

1. Keep the score threshold at 0.1.
2. Accept a face only if the overlap between its box and the box of the MediaPipe landmarks is 0.55 or more. The overlap is the shared area divided by the area of the two boxes together (intersection over union).
3. Use the same rule for the standard detection. 100 of its 494 faces are not on the face.
4. Without MediaPipe, do not use the approximate detection.

On the painted images, with the threshold 0.1, the rule accepts 377 of 390 (97%, interval 95% to 98%) of the second-try faces that are on the face. Of the faces that it accepts, 377 of 395 (95%, interval 93% to 97%) are on the face. This report does not change `lab-js/config.js`.

## Method

1. The images are the 882 generated images of the synthetic face set, version 0.1: 98 identities, 9 poses, 512 x 512 pixels. They show no real person.
2. Each image is measured clean and with three Ghostyles of the gallery. A Ghostyle is a digital makeup pattern. This gives 2646 painted images.
3. TinyFaceDetector of face-api runs one time on each image, with a score threshold of 0.05 and an input of 416. The script saves each box and its score. The results for the thresholds from 0.05 to 0.5 come from these boxes.
4. The paint is digital, thus the face does not move. The reference is the MediaPipe result on the clean image: the box around its 478 landmarks, and the two eyes.
5. A face is "on the face" when the two eyes that face-api finds in its box are at the correct place: the larger eye error is at most 0.25 of the distance between the eyes. This limit comes from [Jesorsky and others, 2001](https://doi.org/10.1007/3-540-45344-X_14). It does not use the overlap, thus it can test an overlap rule.
6. The distance is the one between the descriptor of the face and the clean frontal image of the same identity. A distance at or below 0.60, the [match threshold](/docs/glossary/#match-threshold), is a match.

When a pass finds more than one face, the tools use the one with the highest score. This report does the same.

Each interval is a 95% interval. For the faces, it comes from 2000 random draws of the 98 identities, because the images of one identity are similar. For the photos, it is the interval of Wilson.

Environment: Chromium 159.0.8154.112, headless, face-api on webgl with a software renderer, MediaPipe in `IMAGE` mode on the CPU.

## Checks before the measurement

### One pass in the place of two

On 392 images (98 clean, 294 painted), the two passes of the tools ran with `DETECTOR_OPTIONS` and `APPROXIMATE_DETECTOR_OPTIONS`. The answers, scores, boxes and descriptors were the same as the ones from the single pass, with no difference.

### The earlier numbers

The stored measurement of 19 December has 1146 of 2646 painted images with a face only at the second try, and a median score of 0.23. With the renderer and the Ghostyles of that day (commit `058840c`), this test gets 1146 and 0.23, 486 scores from 0.10 to 0.20, and the same answer on each of the 2646 images.

With the renderer of today the number is 1084, and the median is 0.22. The reason is a change of 21 December: the Ghostyle format became JSON, and the paint now leaves the eyes and the mouth clear. The Ghostyle files say it, and ask for a new measurement. The change has the largest effect on `fuzz-six-thin-lines-1058`, which had paint on an eye and on the mouth: the standard detection finds 395 faces in the place of 320. All the other results of this report use the renderer of today.

The rule on the old paint gives the same picture: 397 of 1146 (35%, interval 32% to 37%) of the second-try faces have an overlap of 0.55 or more.

## Result for each score threshold

| Score threshold | Second-try faces | On the face (share, interval) | On the face, accepted by the rule | Not on the face, accepted by the rule | Images with a face on the face, both passes | Photos without a face where the detector finds one (of 91) | Photos with an animal or an artificial face where the detector finds one (of 24) |
|---|---|---|---|---|---|---|---|
| 0.05 | 1535 | 446 (29%, 27% to 31%) | 432 | 36 | 840 | 41 | 17 |
| 0.10 | 1084 | 390 (36%, 34% to 39%) | 377 | 18 | 784 | 16 | 13 |
| 0.15 | 827 | 335 (41%, 38% to 44%) | 324 | 12 | 729 | 13 | 9 |
| 0.20 | 600 | 270 (45%, 42% to 49%) | 265 | 7 | 664 | 8 | 6 |
| 0.25 | 450 | 207 (46%, 42% to 50%) | 204 | 6 | 601 | 5 | 5 |
| 0.30 | 343 | 170 (50%, 45% to 55%) | 169 | 4 | 564 | 3 | 4 |
| 0.35 | 237 | 123 (52%, 46% to 58%) | 122 | 3 | 517 | 2 | 2 |
| 0.40 | 152 | 85 (56%, 48% to 64%) | 85 | 2 | 479 | 2 | 2 |
| 0.45 | 73 | 43 (59%, 48% to 70%) | 43 | 0 | 437 | 2 | 2 |
| 0.50, no second try | 0 | | | | 394 | 0 | 2 |

The number of images in the sixth column is of 2646, before the rule.

A threshold of 0.05 adds 73 accepted faces to the ones of 0.1, but only 55 of them are on the face (75%, interval 65% to 85%). A threshold of 0.15 removes 53 correct faces and 6 wrong ones. For this reason the proposal keeps 0.1. The choice between 0.1 and 0.15 depends on which error is worse for a tool.

## The result depends on the Ghostyle

| Ghostyle | Standard detection: faces on the face | Approximate detection: faces on the face |
|---|---|---|
| `fuzz-three-bands-opaque-1044` | 0 of 68 | 1 of 302 |
| `fuzz-six-thin-lines-1068` | 4 of 31 | 35 of 385 |
| `fuzz-six-thin-lines-1058` | 390 of 395 | 354 of 397 |

Each Ghostyle has 882 images. On `fuzz-three-bands-opaque-1044` the detector finds an eye or a part of the background, almost never the face. The three Ghostyles are not a sample of all the patterns. Thus the share of 36% describes these three patterns only.

## Photos without a person

The photos are 115 sample files of OpenCV and scikit-image, one for each scene. The list, with sources and SHA-256, is in `scripts-dev/research/approximate-detection/photos.json`. 91 have no face of any type: rooms, streets, objects, printed pages, textures, microscope and sky images. 24 have an animal, a statue, a mask, a toy, a coin or a painted figure. Claude selected them by eye.

- With the threshold 0.1, the detector finds a face in 16 of the 91 photos (interval 11% to 27%), and in 13 of the 24.
- The highest score in a photo without a face is 0.499, on a microscope image, then 0.489, on the image of a retina. Thus no threshold of the table below 0.5 is free of false faces without a second check.
- MediaPipe finds a face in 1 of the 91 photos, a pressure gauge, and in none of the 24. In the gauge, the overlap with the best box of the detector is 0, and that box has a score of 0.09.
- With MediaPipe and the rule together, no photo gives a face, at each threshold from 0.05. With 0 of 91 photos, the real share can still be up to 4%.

## Result for each overlap

This table has the 1535 painted images where the highest score is from 0.05 to 0.5.

| Smallest overlap | On the face, accepted | Not on the face, accepted | On the face, rejected |
|---|---|---|---|
| 0.10 | 446 | 759 | 0 |
| 0.30 | 446 | 263 | 0 |
| 0.40 | 444 | 140 | 2 |
| 0.50 | 437 | 67 | 9 |
| 0.55 | 432 | 36 | 14 |
| 0.60 | 403 | 17 | 43 |
| 0.65 | 280 | 3 | 166 |
| 0.70 | 146 | 0 | 300 |

- On the clean images, the overlap is from 0.63 to 0.88, with a median of 0.74. It is not 1, because the box of the detector is wider than the landmarks. The rule rejects 0 of the 882 clean faces.
- The value 0.55 was selected after a look at the first 121 clean images and their painted versions, then tested on all of them. On one half of the identities, the cuts with the fewest errors are 0.56 and 0.57. On the other half, 0.55 makes 30 errors in 774 images.
- A simpler rule does not work. If the centre of the box must be in the box of the landmarks, 941 faces that are not on the face pass. A small box on an eye has its centre on the face.
- A tool does not have the clean image. With the MediaPipe box of the painted image, the rule gives the same answer in 1526 of 1535 images. MediaPipe finds the face in 2643 of the 2646 painted images.

## What a wrong box does to a reading

With the threshold 0.1 and both passes together, the median distance is 0.51 for the 784 faces that are on the face, and 0.76 for the 794 that are not. The first ones match in 90% of the images, the other ones in 3%. Thus a box on an eye gives a non-match, but it does not show that the makeup changes the descriptor of the face.

This table has the readings of the 882 images of each Ghostyle: match / non-match / no face.

| Ghostyle | Now | Rule on the second try | Rule on both passes |
|---|---|---|---|
| `fuzz-three-bands-opaque-1044` | 1 / 369 / 512 | 0 / 68 / 814 | 0 / 0 / 882 |
| `fuzz-six-thin-lines-1068` | 48 / 368 / 466 | 35 / 34 / 813 | 33 / 9 / 840 |
| `fuzz-six-thin-lines-1058` | 681 / 111 / 90 | 670 / 82 / 130 | 668 / 81 / 133 |

For these patterns, a large part of the non-matches is a failed detection.

## Cases where the rule is wrong

With the threshold 0.1:

- It accepts 18 faces that are not on the face: 7 with `fuzz-six-thin-lines-1068` and 11 with `fuzz-six-thin-lines-1058`. The box covers one side of the face, or it is on the face but the paint moves the eye points. Examples: `faces/018/down-left.jpg` with 1068 (overlap 0.55) and `faces/066/left.jpg` with 1058 (overlap 0.69).
- It rejects 13 faces that are on the face. 7 of them are in the pose `up-left`. In 10 of them the box is smaller than the box of the clean image, with 34% to 70% of its area. In 3 it is larger, for example `faces/010/down-right.jpg` with 1058: 195% of the area, overlap 0.40.
- The face with the highest score can be the wrong one while a second box is correct. This occurs in 19 images, and in 16 of them the second box is on the face. The tools read one face only.
- The two errors change with the eye limit: from 67 wrong accepted faces with a limit of 0.15 to 18 with 0.40, for the scores from 0.05 to 0.5. 131 of the 2922 boxes have an eye error from 0.15 to 0.50.

`results.json` has the list of all the 50 wrong cases from the score 0.05.

## Limits

- The faces are generated and the paint is digital. Real makeup, a camera, bad light and movement were not tested.
- The image has one large face in the centre, with a grey border. Some backgrounds have a part of another generated face. A small face in a wide camera image was not tested.
- The eye points come from face-api, inside the box that the test checks. The paint can move them.
- The tools use MediaPipe in `VIDEO` mode. This test uses the `IMAGE` mode.
- The photos are few, and most of them are not the background of a person at a computer.
- The time of the second try was not measured. The question about the phone is open.
- [Why a result is not a guarantee](/docs/understand/#limits) applies here too.

## Repeat the test

The backend repository must be beside this one, and the Git history must have the commit `058840c`.

```bash
npm ci
cd scripts-dev/research/approximate-detection
node measure.cjs photos
node measure.cjs faces
node measure.cjs control
node measure.cjs empty
node measure.cjs check
node analyse.mjs
```

A command that stops continues from the last image. The raw files go to `experiments/approximate-detection/`, which Git ignores. `results.json` has all the numbers of this report.
