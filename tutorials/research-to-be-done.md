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

## Dark room

**Value to test:** Ghostyle Showroom and Ghostyle Editor say "Too dark" when no clear face is found and the mean light of the picture is below 0.18, on a scale from 0 to 1.

**Status:** measured only on photographs made darker with a program, not on a phone in a dark room. The 26 pictures were test fixtures, most of them synthetic faces, some with a pattern. They were made darker in seven steps, with three levels of noise. The detector missed the face in 317 pictures, and 293 of them were below 0.18. Of the 75 pictures with their first light, none was below 0.18.

**Why it is not sufficient:** the camera of a phone makes a dark picture brighter and adds noise. The picture can be above 0.18 and the detector can still miss the face.

**Experiment:**

1. Use two iPhones and two Android phones, with the front camera, in the same place.
2. Set the light in five steps, from a dark room to an office. Measure it in lux at the face.
3. For each step, record for 20 seconds the mean light of the picture, the detection score and the frames that the clean reading accepts. Do this in the page: no picture leaves the phone.
4. Repeat with five persons or more, with different skin tones.

**Report:** for each phone and each step, the share of the accepted frames and the mean light of the picture.

**Question to answer:** is the light of the picture sufficient to know that the room is too dark, and is the value the same for all the phones?

## Skin tone

**Statement on the homepage (card 5):** skin tone is one possible cause when a Ghostyle that works on one face fails on another.

**Status:** measured on 29 December 2026 with generated faces and digital paint, not on persons: with the same shapes, a larger difference of L* between the paint and the skin lowers recognition by face-api and InsightFace for three of the four Ghostyles. With the difference fixed, YuNet and face-api also find fewer painted faces when the same face gets darker skin; the numbers and the limits are in [Skin tone and the contrast of the paint](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-skin-tone.md).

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

**Status:** the method page has the results of the generated faces (face set version 0.1), the description of how a volunteer gives pictures of the face, and a section for the results of real persons that is empty until 10 persons or more took part. Version 0.1 was done with generated faces only. The method, the numbers and the limits are in `/research-false-positives.html`. The page is in the first group of the Tools menu and in the sitemap. The face set and the results are in the backend repository: `gstmxx-backend`, `storage/research/false-positives/v0.1/`. The backend serves the pictures of the page at `/api/research/false-positives/v0.1/`. Do not put a number of version 0.1 on another public page: the generated faces are more alike than real faces. There is one exception, `/docs/develop/recognition-models.html`, which gives this limit above the table.

**Experiment to do:**

1. Make a face set of real persons who give consent: 20 persons or more, one frontal image and up to eight other head poses for each person. Volunteers send the pictures from the Local Fuzzer to the backend (`POST /api/face-sets`). The backend keeps them private. `tutorials/face-sets.md` in the backend repository gives the rules and the format. The Local Fuzzer has this function: after a job, it shows the pictures and sends them only with consent (`scripts-dev/localfuzzer/face-set-core.cjs`).
2. On the backend, run `npm run export:face-sets -- --name v0.2`. Then run `node scripts-dev/false-positives.cjs measure --dataset <export folder>` and `analyse --dataset <export folder>`. The script reads the export (format 2: measured angles, 1 to 9 pictures for each person). Publish numbers from `results.public.json` only. Copy `results.public.json` to `data/false-positives/results.public.json` and run `node scripts-dev/false-positives.cjs page`: the method page then shows the numbers of the real persons beside the generated faces.
3. For a larger gallery, add the descriptors of other faces as templates only. Give the results with and without them.
4. Paint the best Ghostyle on five persons or more with real makeup and measure again. This gives the difference between the digital paint and the real paint.

**Report:** the false match rate for each threshold, the four results of the search with and without a Ghostyle, the rank of the true identity, and the false match rate between two persons with the same Ghostyle.

**Questions to answer:** does a Ghostyle make false positives or missed persons? Are two persons with the same Ghostyle matched with each other?

## Necessary improvement: no descriptors of real persons on the disk

**Rule to obtain:** the research on false positives keeps the pictures that a volunteer sent, and nothing else that identifies the face.

**Status:** done in the script on 28 December 2026, after version 1.5.4. For real persons, `false-positives.cjs measure` does the full analysis: it writes `results.public.json` only, and each model can measure. A unit test (`tests/unit/false-positives-real-persons.test.js`) fails if a descriptor goes to the disk, also when the command stops before the end. It was tested with generated faces in the format of real persons, not with real persons. An export that an earlier version analysed can still have `measurements.json` and `results.json`: the command gives their names, and the backend deletes them when a person deletes a face set.

**Why the file exists:** to calculate the descriptors takes hours and to calculate the statistics takes seconds. With the file, a developer can change the statistics and run only `analyse` again.

**Change to make:**

1. For real persons, `measure` and `analyse` become one command. The descriptors stay in memory, and the memory is released at the end.
2. The command writes `results.public.json` only: sums and rates, no person. Below 10 persons it writes no file and shows the numbers in the terminal.
3. Synthetic face sets keep `measurements.json` and `results.json`, because they have no person.
4. Remove `ENGINES_FOR_REAL_PERSONS` from the script: with no private file, each model can measure real persons. Keep the deletion rule of the backend (`isDerivedPrivate`) for the exports that are already there.

**Cost:** a change in the statistics for real persons makes a new measurement necessary.

## Transfer to other models

**Statement on the homepage:** a pattern that works on your face is a guide for real makeup against face recognition.

**Status:** measured on 24 December 2026 with digital paint, on five persons (133 poses) and on the 98 generated faces of version 0.1. The method, the numbers and the limits are in [Ghostyles and other recognition models](/docs/develop/recognition-models.html). The technical differences between the models are in the next section. The short result: the small patterns that the Ghostyle Fuzzer finds with face-api do not work against YuNet with SFace, or SCRFD with ArcFace. Three Ghostyles that paint 73% of the face or more have an effect on the three models. On 29 December 2026, a search with two fixed groups of the generated faces measured the area: with blocks of opaque dark and light paint, the smallest tested area with an effect on face-api, SFace and the two packages of InsightFace was 120 cm², about 77% of the front of the face. With 60 and 90 cm², the larger package of InsightFace, which no search used, recognised 94% and 69% of the test images. The report is [Research transfer](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-transfer.md).

On 26 December 2026, 31 test patterns were measured on 20 generated faces, also with the larger files of InsightFace. The report is [Claude Opus science](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/claude-opus-science.md). It answers a part of experiment 2: with the same painted area, only the centre of the face has an effect on InsightFace, and light and dark areas in the opposite order have more effect than more paint.

**Experiment to do:**

1. Find the smallest painted area that has an effect on the three models. Write recipes for the Ghostyle Fuzzer with 60, 90 and 120 cm² of paint, in the place of 30 cm². Run `trial --no-prune`, then `models --all`. With 30 cm², ArcFace recognised at least 91% of the poses with each of 300 patterns, thus a search has nothing to select.
2. Separate the area from the position and the shape. Measure patterns with the same area on the eyes and brows, on the nose, and on the jaw. The opaque patch paints 64% of the face, and ArcFace recognised 57% of the poses; `panda` paints 85%, and it recognised 13%.
3. Compare with clean images from another day, with another light and another camera. The clean images of the five persons come from the same video as the painted ones: this is the easiest case for a model.
4. Paint `panda`, `tiger` or `science-negative-centre` on two persons or more with real makeup and measure with the three models.
5. Do it again with 10 persons or more.

**Report:** for each model, at its own threshold, the poses where the face is found and the poses recognised. Do not compare the distances of two models and do not calculate a mean of the models.

**Question to answer:** how much paint is necessary, and where, for an effect on models that are not face-api?

## The match threshold

**Question:** which match threshold must a measurement use, and how much does the result change with a different one?

**Status:** sources read and first calculation of 27 December 2026. Points 3 and 4 done on 30 December 2026, and point 5 done in part, with generated faces: [The match threshold: which patterns need a strict one](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-match-threshold.md) has the thresholds of the three models at 1% and 0.1%, with intervals, and 45 patterns at each of them. The report of the Ghostyle Fuzzer has the choice of the threshold. On 4753 pairs of frontal generated faces, the thresholds of today accept 8.9% (face-api), 10.6% (SFace) and 13.3% (ArcFace): the 5.5% of the table below is for a turned face against a frontal one. Videos of seven real persons confirm the 17 strongest patterns and, in large part, the order. They do not confirm the exact numbers, which change with the person and with the light. SFace and ArcFace accepted no different person in 504 comparisons, thus their thresholds of 1% and 0.1% are stricter than their names on real persons. Still to do: the answer of the authors, a calibration with real persons who give consent, 0.01% (the pairs are not sufficient), the `natural-makeup` recipes, and the rate that the site must use for its statements. The threshold decides the result as much as the makeup does. A threshold is a choice of the operator: a lower distance limit gives fewer false matches and more missed persons. A result such as "non-match" has no meaning without the threshold and its false match rate.

### Where our thresholds come from

The three thresholds of the project have three different origins.

| Model | Threshold | Origin | Different persons accepted: 98 generated faces | Different persons accepted: five real persons, 6974 comparisons |
|---|---:|---|---:|---:|
| face-api | 0.60 | The author of dlib. The training used this distance, and [the example of dlib](https://github.com/davisking/dlib/blob/master/python_examples/face_recognition.py) gives 99.38% on LFW with it. | 5.5% | 5.5% |
| SFace | 1.128 | OpenCV. It is the value for LFW. [The same table](https://github.com/opencv/opencv/blob/4.x/doc/tutorials/dnn/dnn_face/dnn_face.markdown) gives 1.149 for CALFW and 1.204 for CPLFW: a different set of photos gives a different threshold. | 5.4% to 5.6% | 0.01% |
| ArcFace (`buffalo_s`) | 1.24 | This project. InsightFace publishes none for this file, thus the value is the one that accepts as many generated faces as face-api at 0.60. | 5.4% to 5.6% | 0.07% |

- **1.24 is not the threshold of a system.** It makes three models comparable on generated faces. On the five real persons the three rates are not equal.
- **The thresholds are permissive.** A rate of 5.5% is one false match in 18 comparisons. A police system uses much less: the National Physical Laboratory measured the NEC system of the Metropolitan Police at [0.017% of false identifications](https://www.theregister.com/2023/04/06/uk_police_facial_recognition/) with its default threshold. That rate is for one person against a complete list, and ours is for one comparison, thus the difference is larger than the two numbers show. The scale of NEC is not ours: do not compare the thresholds.
- **A permissive threshold is the difficult test for the makeup.** A pattern that gives a non-match at 1.24 gives it at each lower threshold too. The opposite is not true. This is the prudent direction for a person who tests makeup, but it can hide an effect against a stricter system.
- **Do not mix two values of 1.24.** An old test script of InsightFace also has 1.24 (read in [a copy](https://github.com/hfhust/insightface/blob/master/deploy/test.py)), but for the square of the distance. On our scale it is 1.114.

### The threshold of Guetta and others

[The article](https://arxiv.org/abs/2109.06467) uses a cosine distance of 0.42 for LResNet100E-IR. Section 5.3 has one sentence about it: the threshold was calculated according to all the identities of LFW. It does not give the criterion or the false match rate. It has no result at a different threshold.

The table has the thresholds for ArcFace models that we found. The last column is a calculation with the distances of the first measurement of the guided search (experiment 7 of the next section): all the makeup elements at the highest level, in digital paint, on 11 frontal pictures, with LResNet100E-IR.

| Source | Cosine similarity | On our scale | Criterion | Non-match, of 11 |
|---|---:|---:|---|---:|
| Guetta and others, 2021 | 0.58 | 0.917 | LFW, no rate given | 7 |
| [DeepFace](https://github.com/serengil/deepface/blob/master/deepface/config/threshold.py), its entry for `buffalo_l` | 0.45 | 1.049 | not given | 1 |
| [Zolfi and others](https://arxiv.org/abs/2111.10759), 2021 and 2022: two of the same authors, a ResNet100 with ArcFace, a corridor with a camera | 0.38 | 1.114 | 1% of false acceptances, on 1000 identities of CASIA-WebFace with digital face masks | 0 |
| Test script of InsightFace | 0.38 | 1.114 | not given | 0 |
| DeepFace, its entry for ArcFace | 0.32 | 1.166 | not given | 0 |
| This project, calculated for `buffalo_s` and not for this model | 0.23 | 1.24 | the same rate as face-api on generated faces | 0 |

The order is from strict to permissive. The makeup, the pictures and the distances are the same in each row: the threshold alone changes the result from 7 of 11 to 0 of 11.

**What the article permits to say.** There is no evidence that the authors selected the threshold to get a good result. They say where it comes from. They use the same one without makeup, with random makeup and with the selected makeup, thus the comparison between the three stays valid: 47.57%, 33.73% and 1.22% of the frames. They also ask for seven frames before an alarm, to get fewer false alarms, and a strict threshold agrees with this purpose. The later article asks for seven frames too.

**What is missing.** The value is stricter than the others in the table, and this helps the makeup. At this threshold the system did not recognise the person in 52% of the frames without makeup. The later article, with its threshold, reports 74.83% of the frames recognised without a mask, but the camera, the reference images and the persons are different. Thus 1.22% is a result at one strict threshold. It is not a property of the makeup.

**Two points to ask the authors.** Section 5.3 says "cosine distance" and the formula agrees. If 0.42 was a similarity, it is 1.077 on our scale, near the later article, and the last column becomes 1 of 11. Section 5.2 gives 0.368 as the threshold of the surrogate, with the name of the ArcFace model, but section 4.2 says that the surrogate is FaceNet.

### Limits

The 11 pictures are one frame of a video and ten generated faces, each compared with its own clean picture: this is the easiest case for a model. LResNet100E-IR has no threshold of our own. On the 45 pairs of the ten generated faces it accepts none at 0.917, one at 1.114 and five at 1.24. This is too few to calculate a rate.

### Experiment to do

1. Ask the authors: the criterion and the false match rate of 0.42, distance or similarity, and the model of the threshold 0.368.
2. Select the face set for the calibration. A public set such as LFW has photos of real persons who did not agree to this use. Volunteers give consent, for example in a workshop, with the pictures that the Ghostyle Fuzzer sends (read [False positives in a gallery](#false-positives-in-a-gallery)). The number of persons decides the smallest rate that the set can show: about 25 persons (300 pairs of persons) for 1%, and about 78 persons (3003 pairs) for 0.1%. Decide this before the measurement.
3. For each model, calculate the thresholds for fixed false match rates on this set: 1%, 0.1% and 0.01%. `false-positives.cjs analyse` already writes the one for 0.1% (`calibration`). With real persons the script measures with face-api only (`ENGINES_FOR_REAL_PERSONS`): do the change in [No descriptors of real persons on the disk](#necessary-improvement-no-descriptors-of-real-persons-on-the-disk) first.
4. Add the threshold as a choice in the report of the Ghostyle Fuzzer. The files have the distances, thus a new threshold needs no new measurement.
5. Measure the Ghostyles and the `natural-makeup` recipes again at the three rates.

**Report:** for each model and each pattern, the poses recognised at each false match rate, and the poses recognised without makeup at the same rate. Never one threshold only.

**Questions to answer:** which patterns have an effect at all the rates, and which ones only with a strict threshold? Does the order of the patterns change with the threshold? Which rate must the site use for its statements?

## Other recognition models in the web tools

**Question to decide:** can the web tools (Makeup Lab, Makeup Inspector, Ghostyle Showroom, Ghostyle Editor, Video Analyser) compare a face with more models than face-api?

**Status:** technical analysis of 25 December 2026. Nothing is built. The web tools use face-api only. The Ghostyle Fuzzer and the scripts can use two more engines, `yunet-sface` and `scrfd-arcface`. An engine is a detector and a recognition model that work together. The code is in `scripts-dev/recognition-models/`. The specifications of the authors and the published comparisons are in [Ghostyles and other recognition models](/docs/develop/recognition-models.html#specifications). This section has the numbers of our code, our files and our measurements.

### How each engine works

| | `face-api` | `yunet-sface` | `scrfd-arcface` |
|---|---|---|---|
| Detector | TinyFaceDetector | YuNet, file `2023mar` | SCRFD 500MF |
| Input of the detector | 416 × 416 | 640 × 640, fixed in the file | 640 × 640, other sizes are possible |
| Lowest detection score | 0.5, then a second try at 0.1 in some tools | 0.6, one try | 0.5, one try |
| Points of the face | 68, from a third network | 5, from the detector | 5, from the detector |
| Crop for the recognition model | a square around the eyes and the mouth, without rotation | rotation, scale and shift that put the five points in a fixed place | the same five fixed places as SFace |
| Input of the recognition model | 150 × 150 | 112 × 112 | 112 × 112 |
| Values of the pixels | the library changes them | YuNet: BGR from 0 to 255. SFace: RGB from 0 to 255 | SCRFD: RGB, minus 127.5, divided by 128. ArcFace: RGB, minus 127.5, divided by 127.5 |
| Descriptor | 128 numbers, the length is not 1 | 128 numbers, made to length 1 | 512 numbers, made to length 1 |
| Match | Euclidean distance at or below 0.60 | at or below 1.128, the same as a cosine similarity of 0.363 or more | at or below 1.24, the same as a cosine similarity of 0.231 or more |
| Origin of the threshold | dlib | OpenCV Zoo | calculated in this project, because InsightFace publishes none |
| Runtime | face-api.js, on the GPU with WebGL | onnxruntime-web, on the processor | onnxruntime-web, on the processor |
| Licence | MIT for face-api.js, public domain for the recognition model of dlib | MIT and Apache 2.0 | non-commercial research only |

A wrong value in this table gives no error message. With the wrong order of the colours, or without the alignment, a model gives a descriptor that looks correct and compares badly.

### What is the same

- **The steps:** detection, points, crop, descriptor, distance. A module with one interface can have the three engines. `createOnnxEngine` in `onnx.mjs` has it already: `describe(canvas)` gives the detection, the score and the descriptor.
- **The crop of SFace and ArcFace:** the size and the five fixed places are the same. One crop is sufficient for the two models if they use the points of the same detector.
- **The type of training of SFace and ArcFace:** the two losses work with angles between descriptors. The model of face-api comes from dlib and learned with distances. OpenCV Zoo and InsightFace call their two files MobileFaceNet, but the networks are not equal: the SFace file has 27 convolutions and no residual addition, the ArcFace file has 49 and 12.
- **MediaPipe:** most of the web tools already load its face mesh. It can give the five points and tell if a person is there, but a system with YuNet or SCRFD does not have these points: a test with them is not a test of that system. It is not a recognition model.

SFace and ArcFace are thus not two fully independent opinions. Nobody measured in this project if a pattern for one of them works on the other.

### What is different

**Small patterns.** The Ghostyles that paint 13% to 18% of the face have an effect on face-api. SFace recognises 92% to 97% of the same poses, and ArcFace all of them.

**The detector.** With much paint, SCRFD finds the face much more often than the other two: with `dazzle-false-jaw`, in 64% of the poses, and the other two in 13%. A pattern can thus stop one system at the detection and a second system only at the comparison, or never.

**Different persons.** On 6974 comparisons between two different persons of five, the distance was at or below the threshold in 5.5% for face-api, 0.01% for SFace and 0.07% for ArcFace.

**A tilted head.** face-api does not rotate the crop. The other two do. The table has the clean images of the 10 generated faces in `tests/fixtures/synthetic-faces/`, with the face at 200 pixels, compared with the same image without the tilt.

| Tilt | face-api: found, recognised | YuNet + SFace | SCRFD + ArcFace |
|---|---|---|---|
| 10° | 9, 9 | 10, 10 | 10, 10 |
| 20° | 10, 10 | 10, 10 | 10, 10 |
| 30° | 8, 5 | 10, 10 | 10, 10 |
| 45° | 6, 0 | 10, 10 | 10, 10 |

**The size of the face.** The same 10 clean images, with the face at different widths in an image of 640 × 640 pixels. The number is how many faces the detector finds.

| Width of the face | TinyFaceDetector | YuNet | SCRFD, input 640 | SCRFD, input 320 |
|---|---|---|---|---|
| 24 | 0 | 10 | 10 | not measured |
| 48 to 200 | 10 | 10 | 10 | not measured |
| 300 | 10 | 10 | 10 | 10 |
| 320 | not measured | 10 | 9 | 10 |
| 340 | not measured | 10 | 6 | 10 |
| 360 | not measured | 10 | 0 | 10 |
| 400 | 10 | 10 | 0 | 10 |
| 500 | 8 | 10 | 0 | 10 |
| 600 | 4 | 10 | 0 | 10 |

SCRFD with an input of 640 does not find a clean face that is wider than about half of the long side of the image. The score decreases before that: the median is 0.86 at 240 pixels and 0.79 at 300. In the five videos of the published measurement, the face was 103 to 284 pixels wide in the same scale, thus below the limit. A person near a phone or a laptop can be above it. Then "no face found" is a result of the size and not of the makeup. The authors of YuNet give a range of about 10 to 300 pixels, but YuNet found these 10 faces up to 600.

### Size and time

| | Library | Models | Library and models, with gzip |
|---|---|---|---|
| `face-api` | 1.3 MB | 7.0 MB | 4.9 MB |
| `yunet-sface` | 11.3 MB | 38.9 MB | 39.0 MB |
| `scrfd-arcface` | 11.3 MB | 16.1 MB | 17.8 MB |

OpenCV Zoo also has SFace with 8-bit weights: 10.7 MB (`face_recognition_sface_2021dec_int8bq.onnx`), with almost the same published accuracy. Nobody tried it here.

Median times for one image of 512 × 384, in milliseconds. The computer is a server with an Intel Xeon at 2.3 GHz and no GPU, with Chromium. The ONNX engines use one thread.

| | Detector | Recognition model | All the steps |
|---|---|---|---|
| `yunet-sface` | 35 | 47 | 91 |
| `scrfd-arcface` | 62 (18 with an input of 320) | 32 | 100 |
| `face-api`, WebGL without a GPU | 330 | not measured alone | 573 |

On this computer the ONNX engines are faster. This does not say that they are faster on a computer with a GPU: there face-api runs on the GPU. The only time of a real GPU in this file is 91 ms for the standard detection of face-api (section on the approximate detection). Nobody measured the ONNX engines on a phone.

### What the web tools take from face-api today

1. **The threshold 0.60.** `lab-js/workshop/recognition.js` has the constant. `realtime/realtime.js`, `video-loader/analysis.js`, `loader.js` and `realtime/realtime-gallery.js` have their own copy. The texts in `i18n.js` and `agent/src/reference.mjs` have the number too.
2. **The saved faces.** The record in `localStorage` has one model for all the faces (`FACE_DESCRIPTOR_MODEL`). With another model id, the tools read an empty archive, and the next save writes over the old faces. A descriptor of SFace has 128 numbers, the same as face-api: `isFaceDescriptor` accepts it, and the distance between the two is a number without meaning. The model id must be beside each descriptor.
3. **The 68 points.** The quality check of the clean face (`realtime/realtime-capture.js`: roll, yaw, position in the frame), the preview in Ghostyle Editor, and the tracking in Ghostyle Showroom when the mesh does not load. YuNet and SCRFD give five points. The MediaPipe mesh can take this work.
4. **The approximate detection.** The second try at 0.1 is a rule for the scores of TinyFaceDetector. A score of 0.1 has another meaning for the other detectors.
5. **The scales on the screen.** The margin of 0.05 above the threshold ("near"), the noise floor, the graph and the radial plot are for distances of face-api. Each model needs its own values.
6. **The sessions of Video Analyser.** A session has one threshold (`faceDistanceThreshold`) and the name of the face-api library. With a second model, each distance needs its model and its threshold beside it.

### Proposal

1. Begin with `yunet-sface`. The licences permit its distribution. The files of InsightFace cannot be on the site or in the extension. To download them from another host in a web tool, rule 7 of `AGENTS.md` must change, and the person must see the licence first.
2. Keep face-api as the default. Load the second model only when a person asks for it, and give the size before the download.
3. Begin with a check of one frame ("compare this frame with another model") in Makeup Lab and in Ghostyle Showroom, and not with a continuous reading. It needs no new graph.
4. Move `engines.mjs` and `onnx.mjs` from `scripts-dev/` to `lab-js/`, and run the engine in a Web Worker: one thread of the processor works for about 0.1 seconds for each image, and the page must not stop.
5. Give one result for each model, at its own threshold: face not found, match or non-match. Do not show two distances on one scale. Do not calculate a mean.
6. Save one descriptor for each model in the same saved face. An old saved face has face-api only: the tool asks for a new clean image.

### Experiment to do

1. Measure the time, the memory and the download on two phones and two laptops, in Chrome, Firefox and Safari. Compare one thread, more threads and WebGPU. More threads need a page with cross-origin isolation, and neither the development server nor the backend sends the headers for it.
2. Measure the painted poses again with SCRFD at 640 and then, if there is no face, at 320. Count how many "face not found" become a face. If the number is not small, change the engine and measure the published tables again.
3. With clean videos of five persons or more, measure the noise floor of each model: the distance between clean poses of the same person.
4. Check the threshold 1.24 with real persons. It comes from generated faces. Read [The match threshold](#the-match-threshold).
5. Try the SFace file with 8-bit weights, and the YuNet file with a free input size (`face_detection_yunet_2026may.onnx`). Compare the descriptors and the results with those of the current files.
6. Search patterns with SFace and measure them with ArcFace, and the opposite. The Ghostyle Fuzzer does this: select the two models for the same recipe.
7. Compare the random search with a guided one. [Guetta and others](https://arxiv.org/abs/2109.06467) used an algorithm to select natural makeup against FaceNet, and it worked against ArcFace on 20 persons with real makeup. The random search of the Ghostyle Fuzzer with face-api did not give patterns for ArcFace. Find which of the two causes this: the model that selects, or the type of search.

   **First measurement, 27 December 2026.** Usual makeup in digital paint, 12 steps, on 11 frontal pictures: one frame of `my-moving-face.mp4` and the ten generated faces of `tests/fixtures/synthetic-faces/`. The number is the mean distance from the clean picture of the same face. The last column is LResNet100E-IR from the ONNX Model Zoo, the model that the article attacks. It is not in the repository.

   | Search | face-api | SFace | ArcFace (buffalo_s) | LResNet100E-IR |
   |---|---:|---:|---:|---:|
   | Random, four seeds | 0.28 | 0.61 | 0.62 | 0.54 |
   | Heatmap with face-api, as in the article, two seeds | 0.32 | 0.66 | 0.67 | 0.60 |
   | Greedy with face-api | 0.45 | 0.80 | 0.82 | 0.77 |
   | Greedy with SFace | 0.42 | 0.90 | 0.85 | 0.79 |
   | Match threshold | 0.60 | 1.128 | 1.24 | not known |

   The greedy search with face-api gave a larger distance than the mean of the random makeup on 11 of 11 faces, with each of the four models. Thus the effect moves from one model to another, and the type of search changes more than the model that selects. The greedy makeup is also stronger: with the same intensity, about half of the difference stays. The effect is not sufficient for a non-match: at the thresholds of this table, 1 of 11 faces with face-api and none with SFace or ArcFace.

   The article uses a much stricter threshold for ArcFace, and the result depends on it: read [The match threshold](#the-match-threshold). The article also gives two different names for the surrogate. If its stop was measured with ArcFace, the test was not a transfer.

   The recipes `natural-makeup`, `natural-makeup-heatmap` and `natural-makeup-random` of the Ghostyle Fuzzer repeat this on a video. There the seed draws the colours, and in the table above the greedy search could choose them too. With seed 1 on the same 11 pictures, the recipes gave these mean distances, and no non-match:

   | Recipe | Intensity | face-api | SFace | ArcFace (buffalo_s) |
   |---|---:|---:|---:|---:|
   | `natural-makeup-random` | 3.0 | 0.24 | 0.54 | 0.57 |
   | `natural-makeup-heatmap` | 4.9 | 0.31 | 0.66 | 0.66 |
   | `natural-makeup` | 5.8 | 0.38 | 0.73 | 0.76 |

   To do: a control with the same intensity and not only the same number of steps, more real persons, a search on more than one pose, a search with SFace, and real makeup.

**Report:** a table with one row for each device and one column for each engine. For the patterns, the poses found and the poses recognised, for each model.

**Questions to answer:** is a second model fast enough on a phone? Does a second model change what a person does with the makeup? Do SFace and ArcFace fail with the same patterns?

## Commercial systems: which ones we can test

**Question:** can we measure a Ghostyle with a system that is sold or used today, and not only with open models?

**Status:** sources read on 25 December 2026. No system in the first four rows was tested. These are notes. They are not a plan to add a system to the Ghostyle Fuzzer.

| System | Can we get it? | How a test is possible |
|---|---|---|
| **SAFR** (RealNetworks) | Yes, with a licence. A developer account has a [free trial of 30 days](https://safr.com/?p=3597). | On our computer. The [Embedded SDK](https://docs.real.com/esdk/jetson/SAFR_Embedded_SDK_Overview.html) has the model files, and one version is for [Linux x86](https://docs.real.com/guides/safrdocs/SAFR_System_Requirements.html). |
| **Google Photos** | No. Google does not publish the model. | By hand only, with the face groups of an account. |
| **Corsight** | No. We found no download and no trial. | Only with a customer or a laboratory that has it. |
| **Oosto** (before: AnyVision), now part of [Metropolis](https://techcrunch.com/2025/01/20/sources-ai-vision-startup-metropolis-is-buying-oosto-formerly-known-as-anyvision-for-just-125m) | No. We found no download and no trial. | Only with a customer. |
| **InsightFace, larger files** (`buffalo_l`) | Yes. The licence permits non-commercial research only. | With our scripts. It is an open model and not a system in use, but it is stronger than the files that we have. |

**SAFR.** Its [developer terms](https://safr.com/safr-developer-terms/) do not permit distribution, reverse engineering, competitive analysis, or a use that harms the company commercially. The credentials cannot be in an open source project. We found no clause about the publication of test results. A lawyer must read the terms before a person accepts them. We do not know if the SDK gives a distance or only a match.

**Google Photos.** The [policy of the API](https://developers.google.com/photos/support/api-policy) does not permit its use to make groups of faces, and the [Cloud Vision API](https://docs.cloud.google.com/vision/docs/detecting-faces) finds faces but does not recognise persons. A test by hand: put clean and painted generated faces in a new account, give a name to the group of each clean face, and look where the painted ones go. Google Takeout writes the [names in a JSON file](https://photostructure.com/guide/people/) for each photo. Google says that a group can also use [characteristics other than the face](https://support.google.com/photos/answer/6128838): use a different background and different clothes in each image. Do not use images of real persons. Read the terms of the account first. FaceNet is a published model of Google from 2015. We found no source that says that Google Photos uses it.

**Corsight.** There are independent measurements, without makeup. The National Physical Laboratory of the United Kingdom tested the version of Essex Police: it [identified 89%](https://www.biometricupdate.com/202603/evaluations-of-corsight-live-facial-recognition-follow-essex-police-trial) of the persons on the list. NIST has a [page for an algorithm of 2022](https://face.nist.gov/frte/reportcards/11/corsight_003.html).

**The larger files of InsightFace.** On 25 December 2026 they ran with our code, in a temporary copy. The table has 12 generated faces with 8 poses each, thus 96 images for each pattern, with digital paint. The threshold of each model accepts 5.5% of the wrong pairs of the same faces. The number is the images recognised, in percent.

| Pattern | `buffalo_s`, in the Fuzzer | `buffalo_l` |
|---|---|---|
| panda | 3 | 3 |
| tiger | 1 | 1 |
| dazzle-false-jaw | 0 | 0 |
| dazzle-broken-bridge | 56 | 82 |
| dazzle-split-lines | 76 | 95 |

The patterns that paint 73% of the face or more have the same effect on the two models. The other two paint 38% and 54%, and they have less effect on the larger one. Thus a result with a small open model can be too good. The larger files are 191 MB, and one image takes about 9 times longer.

**Questions to answer:** can a researcher publish a measurement made with the SAFR trial? Does a customer of Corsight or of Oosto want to do a test with us? With 98 generated faces and with the five persons, is `buffalo_l` again stronger against the patterns that paint about half of the face?

## Drones with face recognition

**Question:** does a pattern that has an effect on a camera in front of the face also have an effect on a camera on a drone?

**Status:** not measured. We read the sources and made one first measurement of small faces, without paint. In a short search we found no published test of makeup with images from a drone. Until there is a measurement, do not write on the site that a Ghostyle has an effect on a drone.

### Which drones and which models

| Source | What it says | What it does not say |
|---|---|---|
| [Contract of the US Air Force with RealNetworks](https://highergov.com/contract/FA864922P0006), October 2021, up to 729,056 dollars | Adapt SAFR to a small autonomous drone, for special operations and intelligence. | If the result is in use. |
| [Calcalist](https://www.calcalistech.com/ctech/articles/0,7340,L-3884249,00.html), December 2020 | SightX, a company of Rafael and AnyVision, has drones that find persons and see if they have weapons. Face recognition comes later. | If face recognition was added. |
| [The Intercept](https://theintercept.com/2025/11/21/fbi-ai-surveillance-drones-facial-recognition/), November 2025 | The FBI asks companies for information about drones with face recognition. | It is a request for information and not a purchase. |
| [BRIAR](https://arxiv.org/abs/2211.01917v1), a research programme of the US intelligence agencies | A set of images from drones and from far cameras, to develop recognition. | Which product uses the results. |

SAFR is the only model in this table that a person can ask for: read the section before this one. For Corsight and Google Photos, [the sources about Gaza](https://afsc.org/gaza-genocide-companies) describe cameras of soldiers and cameras at checkpoints. They do not describe drones.

In France, the police must not use face recognition with images of drones, [in real time or later](https://cnil.fr/fr/les-drones-equipes-de-cameras-pour-la-securite-publique). The rules of other countries are to be read.

### What is different from our measurements

- **The face is small.** Width of the face in pixels = width of the image × 0.15 m ÷ (2 × distance × tan(angle of the lens ÷ 2)). The table is a calculation for an image of 3840 pixels and a face of 15 cm.

| Distance | Wide lens, 70° | Zoom, 10° |
|---|---|---|
| 5 m | 82 | 658 |
| 10 m | 41 | 329 |
| 20 m | 21 | 165 |
| 50 m | 8 | 66 |
| 100 m | 4 | 33 |

- **The detector makes the image smaller.** YuNet and SCRFD read 640 × 640 pixels here. An image of 3840 pixels becomes 6 times smaller, and the face too. A system for drones must cut the image into parts or use a larger input. We do not know what the products do.
- **The camera is above.** Our generated faces have a pitch of 12° at most. From above, the forehead and the nose are in view, and the parts of a pattern under the mouth can be hidden. A hat hides more.
- **A thin line can disappear.** On a face that is 24 pixels wide, a line of 1 cm is 1.6 pixels wide.
- **The image has other defects:** movement, vibration, compression and air between the camera and the person.
- **The face is not the only information.** The systems of BRIAR put together the face, the shape of the body and the walk ([FarSight](https://arxiv.org/abs/2505.04616)). Makeup changes the face only.

### What the research says

- **Recognition from a drone is difficult, and it becomes better.** The set [DroneSURF](https://research.iitj.ac.in/publication/dronesurf-benchmark-dataset-for-drone-based-face-recognition) has 200 videos of 58 persons. A [review of 2025](https://arxiv.org/abs/2511.17674) gives 99.13% for VGGFace on LFW, and 16.78% and 4.95% on the two parts of DroneSURF. A [test of 2026](https://arxiv.org/abs/2604.26598) gives 72.91% and 41.62% for AdaFace, for the correct person in the first place.
- **The size is important.** In a [study of five systems of BRIAR](https://arxiv.org/abs/2409.01514), a head of less than 30 pixels gave about 76 times more wrong matches than a head of more than 90. The study found no clear difference between drones and near cameras on the ground, because the drones were very different from each other.
- **Distance and angle stop the detection.** On the set DroneFace, a [test with RetinaFace](https://arxiv.org/abs/2011.07689) found all the faces up to 8.5 m when the camera had no angle. Then the result decreased with the distance and with the angle.

### First measurement: small faces without paint

98 generated faces with the head 12° down, in an image of 640 × 640 pixels, compared with the frontal image of the same person. The images are sharp: this is the easiest case. The width is the one of the box of YuNet. The number is how many of the 98 the model finds, then how many it recognises at its threshold.

| Width of the face, in pixels | YuNet + SFace | SCRFD + ArcFace |
|---|---|---|
| 200, 96, 64, 48, 32 and 24 | 98, 98 | 98, 98 |
| 16 | 90, 74 | 95, 95 |
| 12 | 64, 4 | 82, 42 |

A small face is thus not sufficient to stop these two models. face-api was not measured.

### Experiment to do

1. **Without a drone, small faces:** paint the Ghostyles on the generated faces, then make the face 64, 32, 24 and 16 pixels wide. Compare the large patterns with the thin lines.
2. **Without a drone, from above:** record a person from a balcony or a pole at 3 m or more, at three distances, with and without a hat. The Ghostyle Fuzzer can read this video if the face is large enough for the atlas.
3. **With a drone:** use a closed place, persons who gave their consent, and the flight rules of the country. No other person must be in the images. Record the height, the distance, the lens and the width of the face.
4. Measure the clean face first in each position. If the model does not recognise the clean face, the position says nothing about the pattern.
5. Delete the images and the descriptors after the measurement.

**Report:** for each model and each position, the width of the face in pixels, the images where the face is found and the images recognised, clean and painted.

**Questions to answer:** at which width does a thin line lose its effect? Which part of the face is the most important from above? Is a large pattern on the forehead and the nose sufficient?

## Least makeup

**Statement on the homepage (first screen):** the aim is the least invasive makeup that works for each person.

**Status:** measured on 29 December 2026 on 20 generated faces in three poses, with digital paint: with face-api a person can remove a median of 74% of the painted area of `dazzle-split-lines` and 52% of `dazzle-broken-bridge` before the model recognises the face, with YuNet and SFace 23% and 34%, and with SCRFD and ArcFace the first one has no effect and the second one works on 2 faces of 20. The painted area predicts the change better than the contrast with the skin with each of the three models, but fainter paint on the same area also loses its effect: read [Least makeup](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-least-makeup.md).

**Experiment:**

1. Start from a pattern that stops detection or gives a non-match on one face.
2. Remove one shape, or make one shape smaller. Keep the colours, the pose, the light and the camera.
3. Measure again. Record the painted part of the face, face found or not, and the distance.
4. Repeat until the model matches the face again. The step before it is the least makeup for this face and this model.

The Ghostyle Fuzzer gives `coverage`, the part of the face oval that has paint on it. Use it as the painted part.

**Report:** for each face, the painted part of the first pattern and of the least pattern, with the result of each step.

**Questions to answer:** how much paint can a person remove before the result changes? Which is the better measure of "invasive": the painted area, or the contrast between the paint and the skin?

## Recipes of the Ghostyle Fuzzer that repeat each other

**Question:** which recipes of the table give a different result, and which ones are the same experiment again?

**Status:** measured on 27 December 2026. The table had 24 rows. It now has 9, because most of the rows were variants of three recipes.

**Method:** 10 generated faces, frontal pose only. SFace and ArcFace measured 50 patterns of each row (5 on each face), and face-api 20 (2 on each face). Each number is the mean change of the distance from three bands at 80% opacity with the same seeds. The unit is the standard deviation between the random patterns of one recipe on one face. All the rows paint 10% to 16% of the face.

| Row | SFace | ArcFace | face-api | Now |
|---|---:|---:|---:|---|
| White, black, any colour, perceived contrast | -0.25 to +0.15 | -0.30 to +0.33 | -0.33 to +0.09 | option |
| Three bands, opaque | +0.18 | +0.17 | +0.19 | `bands` |
| Three bands, no overlap | +0.23 | +0.16 | -0.04 | option |
| Bands on the eyes | +1.25 | +0.60 | -0.26 | `bands-eyes` |
| Bands on the nose and the cheeks | -0.74 | +0.05 | -0.12 | `bands-nose` |
| Bands on each zone but the eyes | -0.62 | -0.12 | -0.36 | option |
| Four lines of 6 cm | +0.17 | +0.10 | +0.22 | option |
| Five lines on the forehead and the cheeks | +0.61 | +0.90 | +0.74 | option |
| Six lines of 5 cm | +0.63 | +0.74 | +0.47 | option |
| Ten lines of 3 cm | +0.86 | +1.23 | +0.36 | `lines` |
| Two circles | -0.61 | -0.62 | -0.41 | option |
| Three circles | +0.13 | +0.45 | +0.07 | option |
| Four circles | +0.64 | +1.05 | +0.80 | `circles` |
| Two patches of 5 × 3 cm | -0.48 | -0.39 | -0.40 | removed |
| One band of 15 cm | -0.56 | -1.07 | -0.90 | option |

- **The place of a pattern changes the result more than its colour.** With paired seeds the rows with other colours had the same shapes in the same places.
- **The five rows now have the same opacity.** Before, `bands-eyes`, `bands-nose` and the ten lines had 80%. With opaque paint the distance increases by 0.15 to 0.30 (SFace, ArcFace).
- **The old mixed recipe had no patterns of its own.** For each seed it was the recipe with two, three or four circles.

**Limits:** generated faces and one pose. SFace and ArcFace recognised the face with each of these patterns, thus the table compares changes of the distance and not failures of the recognition. With face-api, 10 of the 380 patterns hid the face: they have no distance and are not in the means. The standard error is 0.04 to 0.22 for SFace and ArcFace, and 0.06 to 0.41 for face-api. The five rows were selected with the same data that shows their effect: repeat the comparison on videos of persons.

## Other approach

These notes are from the time before the table had 9 rows. `scripts-dev/ghostyle-fuzz/former-recipes.cjs` has the recipes that have no file any more.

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

**Status:** on 2646 painted images of generated faces, only 36% of the 1084 faces of the second try are on the face, and without MediaPipe no score threshold below 0.5 is free of false faces in photos without a person. The proposal is to keep 0.1 and to accept a face, also from the standard detection, only if its box has an overlap (intersection over union) of 0.55 or more with the box of the MediaPipe landmarks: [report](https://github.com/vecna/ghostmaxxing/blob/main/tutorials/research-approximate-detection.md).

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
