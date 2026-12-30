# Changelog

## Unreleased

- `false-positives.cjs`: for real persons, `measure` does the full analysis. The
  face descriptors stay in memory. The command writes `results.public.json` only,
  and below 10 persons it writes no file and shows the numbers in the terminal.
  `analyse` is for synthetic face sets. `--public-map` is now an option of `measure`.
- `false-positives.cjs`: each recognition model can measure real persons.
- `false-positives.cjs`: `measure` refuses real persons when `DEBUG` is on for
  Playwright, because that log has the descriptors.
- A unit test fails if a descriptor of a real person goes to the disk, also when
  the command stops before the end.
- New research on the transfer of a pattern to other recognition models:
  `tutorials/research-transfer.md`. With blocks of opaque dark and light paint,
  on the 98 generated faces in two fixed groups, the smallest tested area with
  an effect on face-api, SFace and the two packages of InsightFace was 120 cm².
  With 60 and 90 cm², the larger package, which no search used, recognised 94%
  and 69% of the test images.
- New folder `scripts-dev/research/transfer/`: `transfer.mjs` searches patterns
  with a fixed painted area (random, random in the centre, guided) with one
  model, and measures them with the others. It saves each measurement and can
  start again. The folder has the recipes, the two groups, three candidate
  Ghostyles that are not in the gallery, and the numbers of the report.
- `tutorials/research-to-be-done.md`: the status of "Transfer to other models"
  has the result and the link to the report.
- New unit test `tests/unit/research-transfer.test.js`.
- `tutorials/research-approximate-detection.md` has a new measurement: where the
  faces of the approximate detection are. On 2646 painted images of generated
  faces, 36% of the faces of the second try are on the face. The report proposes
  a rule for the overlap with the MediaPipe landmarks. The tools do not change.
- New folder `scripts-dev/research/approximate-detection/` with the scripts, the
  list of the photos and the results.
- New report `tutorials/research-skin-tone.md`: the contrast between the skin and
  the paint, measured with four Ghostyles and three recognition models on
  generated faces. The section "Skin tone" of `tutorials/research-to-be-done.md`
  has the result.
- New folder `scripts-dev/research/skin-tone/` with the scripts and the results
  of this research. The tools and the site do not use it.
- Ghostyle Fuzzer: two new recipes, `three-bands-minified` and
  `lines-minified`, with about one third less paint than the originals. On 40
  generated faces the effect was not lower with face-api, SFace and ArcFace.
  SFace and ArcFace still recognise almost each image. The originals did not
  change.
- New folder `scripts-dev/research/minified-recipes/`: the scripts and each
  measurement behind the two recipes.
- Ghostyle Fuzzer report: **Match threshold** shows the same measurements with a
  different threshold: the one of the measurement, or the one that accepts 1% or
  0.1% of the pairs of generated faces. The report calculates the scores again
  from the saved distances. The first value does not change. With real persons
  the other two can be stricter than their names.
- New report `tutorials/research-match-threshold.md`: the thresholds of face-api,
  SFace and ArcFace at 1% and 0.1% of false matches on 98 generated faces, and 45
  patterns at each of them. 17 patterns are strong with each model at each
  threshold. Videos of seven real persons confirm these 17 patterns and, in large
  part, the order of the patterns. They do not confirm the exact numbers.
- New folder `scripts-dev/research/match-threshold/`. `run.mjs` measures the
  generated faces. `persons.mjs` repeats the comparison with videos of persons
  who give consent: the descriptors stay in memory, and the repository has sums
  for all the persons together only.
- New unit test `tests/unit/research-match-threshold.test.js`.

## 1.5.4 (28 December 2026)

- Ghostyle Editor: a person can always leave the clean reading. After nine
  seconds the message over the camera has a button, **Draw without a reading**, or
  **Continue with face #1** when a face is in use. It is there also while the
  recognition model loads. Before, the reading started again without end, and the
  only way out was **Cancel** in the bar.
- Ghostyle Editor: when the recognition model gives an error or no answer, or the
  camera picture stops, the message says after six seconds that the reading
  stopped. Before, the message stayed on "Hold still for two seconds".
- Ghostyle Editor and Ghostyle Showroom: in a dark room the message is "Too dark.
  Add light." also when the model finds no face. Before, it was "No clear face
  yet". After a try without sufficient good pictures, the message asks for more
  light. The limits that accept a picture do not change.
- Ghostyle Showroom: **Continue without a reading** comes also when the first
  detection of the model does not end, and it is in the frame on a phone on its
  side.
- `npm run docs` works again: four comments of the page Join the research had
  types that JSDoc cannot read. `npm run check` now finds such a type.
- Ghostyle Fuzzer: the table has 9 rows in the place of 24. `bands`,
  `bands-eyes`, `bands-nose`, `lines` and `circles` are the five recipes of
  Standard and Deep, all with opaque paint. Quick runs `bands`, `bands-nose` and
  `lines`. The rows of `existing-ghostyles` and `natural-makeup` do not change.
- The options of a row, and of `trial`, have the number of shapes (`--count`),
  the length (`--length`), the opacity (`--opacity`) and the rule for the colours
  (`--palette`). A different value goes in the name of the recipe, such as
  `three-bands-opaque` or `lines-6x5cm`. The agent tool `fuzzer_start_job` has the
  same options.
- 17 recipe files are removed and `ten-hairlines.json` is now `lines.json`. The
  old file names stay valid: an old job, or an old command, gives the same recipe
  ids and the same patterns. The reports of old jobs do not change.
- `bands-eyes` and `bands-nose` had an opacity of 0.8. Set it to 0.8 to compare a
  new job with an old one.
- `tutorials/research-to-be-done.md` has the measurement that selected the rows.
- New folder `slides/` with the slides of the talk at 40C3, 28 December 2026:
  `/slides/40c3.html`. The source is `slides/40c3.md`. `npm run slides` builds
  the page with `scripts-dev/slides-build.cjs` and the copy of reveal.js 6.0.2
  in `slides/vendor/reveal/`. The page makes no request to a third party. The
  right arrow goes to the next main slide, the down arrow goes to a deep-dive
  slide, and each slide shows its number and the part of the talk.
- The documentation directory links to the slides. The sitemap has the page,
  and `install-client-interface.cjs` copies `slides/` to the site.
- New page **Join the research** (`/join-research.html`): a person gives 9
  pictures at most of the face to the research on collisions, with the camera of
  a phone or a computer. The page shows the pictures and the consent text before
  it sends them. The receipt has a private link: with it the person withdraws the
  consent and the server deletes the pictures. English, Italian and Portuguese.
- Menu: **Research on collisions** (before: False positives, in the Research
  menu) is now in the first group of the Tools menu, with the button **Join the
  research**. The homepage has the button in Public space is becoming hostile.
- Data protection describes the new source of the pictures and its receipt.
- Search engines can list the page of the research on collisions: it has no
  `noindex`, and it is in the sitemap.
- `tutorials/research-to-be-done.md` has a new section, The match threshold:
  where the three thresholds of the project come from, the threshold of Guetta
  and others (2021), and how the result changes with a different one.
- The guide of the Makeup Inspector has a note about a makeup app as a guide for
  the makeup steps.
- Ghostyles and other recognition models: the result of Guetta and others (2021)
  now has two cautions, about its match threshold and about the model that
  selected the makeup.

## 1.5.3 (27 December 2026)

- Ghostyle Fuzzer: three recipes with usual makeup, `natural-makeup`,
  `natural-makeup-heatmap` and `natural-makeup-random`. They follow Guetta and
  others (2021). The first two choose each step with face-api, the third one is
  the control. The other models measure the same makeup. The recipe format has a
  new shape, `makeup`. The ids and the patterns of the other recipes do not
  change.

## 1.5.1 (25 December 2026)

- `tutorials/research-to-be-done.md` has two new sections of notes: which
  commercial face-recognition systems we can test, and drones with face
  recognition.
- Ghostyle Transfer: **Upload new Ghostyle**, next to the download, sends the
  Ghostyle for a review, as in the Ghostyle Editor. It sends the file only, not
  the photos. If the server refuses the id, the file to download gets the new
  one too.
- Ghostyle Transfer: **Save clean face to Lab** is now **Add to Saved Faces**,
  and the messages about the distance say “saved face” in the place of “Lab
  reference”.
- Homepage: the FAQ says which face-recognition models the web tools and the
  Ghostyle Fuzzer use. Each name links to a page that describes the model.
- `/docs/develop/recognition-models.html` has the specifications of the models,
  their known weaknesses and links to the research that compares them. The guide
  of the Ghostyle Fuzzer links to it.
- `tutorials/research-to-be-done.md` has the technical analysis of YuNet with
  SFace and of InsightFace for the web tools: how each model works, what is the
  same as face-api, size, time, and what must change in the tools.
- Ghostyle Fuzzer: the page has a table of recipes and models. A square is one
  experiment. The name of a model selects all its recipes, and the number in the
  left column is the number of random patterns. Each square shows its time, and
  the total changes with each click. Before, a job used face-api only.
- The Docker image of the Ghostyle Fuzzer has YuNet and SFace. The page
  downloads InsightFace (SCRFD and ArcFace) with one click, after it shows the
  licence. The files go to the data volume.
- `ghostyle-fuzz.cjs trial --engine <model>` measures the random patterns of a
  recipe with one model, without trials of face-api, and writes the best ones
  for that model as Ghostyles. The report and the summary have each model.
  Public Research takes the results of face-api only, as before.
- Ghostyle Fuzzer: the estimate of the time uses the speed that the earlier jobs
  measured on the same computer. The estimate of the atlas was too long.
- `docker/smoke-test.sh` looks for the current names of the Ghostyle files. It
  looked for the names of an older version.
- `ghostyle-fuzz.cjs models` measures the trials of the Ghostyle Fuzzer, or the
  Ghostyles of the gallery, with other recognition models: YuNet with SFace and
  SCRFD with ArcFace. Each model has its own threshold and its own clean images.
  The report then has one table for each model, with no mean and no common
  ranking.
- New page `/docs/develop/recognition-models.html`: the same patterns with three
  models, on five persons and on generated faces. The small patterns of the
  Ghostyle Fuzzer have an effect on face-api only. The guides of the Ghostyle
  Fuzzer link to it.
- The threshold of SCRFD with ArcFace is 1.24 in the place of 1.093. InsightFace
  publishes none: with 1.24 the model has the same false match rate as the other
  two on the generated faces.
- `false-positives.cjs --engine`: the script can measure a face set with two
  other recognition models, YuNet with SFace and SCRFD with ArcFace. It tells if
  a Ghostyle has an effect on more than face-api. Without the option the numbers
  are the same as before. `scripts-dev/recognition-models/setup.mjs` downloads
  the model files, which are not in the repository or on the site. The script refuses real persons with these two models: an older backend
  does not delete the files of these models when a person deletes a face set.
- `false-positives.cjs analyse` writes `calibration` in the results: the
  threshold with not more than 1 false match in 1000 comparisons, and the face
  set that gave it. Each model has its own threshold.
- `false-positives.cjs measure --ghostyles all,controls` measures all the
  Ghostyles and five controls: a large opaque patch and four random patterns
  with the recipes of the Ghostyle Fuzzer. The results with three models
  are in `/docs/develop/recognition-models.html`.
- `onnxruntime-web` is a new development dependency, for `scripts-dev/` only.
- Makeup Lab has the face check on the camera image, with the result in words.
  If the standard detection finds no face, the lab does the approximate
  detection. Before, it did only the standard detection. **Save** still uses
  only the standard detection, and its message now tells when that one finds no
  face.
- Makeup Lab: “No face found” (a person is there, the two detections find no
  face) and “No face in frame” (nobody is there) are two different results.
  Before, the lab wrote “No face in frame” for the two. MediaPipe makes the
  difference, thus the lab loads it when the page starts and not with the first
  3D mesh.
- Makeup Lab: in the last eight seconds, stripes on the top edge of a segment
  show that the standard detection found no face. A grey segment shows that
  there was no face in the frame.
- `lab-capture.cjs measure` tells which detection found the face. A pair that
  had no face with the standard detection can now have a distance.
- Ghostyle Showroom: the Makeup mode is removed. **Customize Ghostyle** opens
  the two searches and has a wrench icon.
- **Saved Faces** (`saved-faces.html`), a new page, shows the faces that the
  tools saved in this browser. Select a face to use it: the open tools change at
  once. A double click on the face in use deletes it after one second, and a
  click in that second cancels. A face can have a name, and its descriptor and
  its source can be downloaded as JSON. The page replaces the dialog **Faces** of
  Makeup Lab.
- The tools share the saved faces. Ghostyle Showroom, the Ghostyle Editor
  and the Makeup Inspector start with the face in use. If there is none, they
  take a clean reading and save it, with the five start images. Before, the
  Showroom and the Editor saved nothing. Makeup Lab still compares with all the
  faces.
- The bar of each tool shows the face in use, with its picture, and how many
  faces the browser has. It opens Saved Faces in a new window. The **+** next to
  it takes a new face in the open tool, and the other faces stay. The person can
  go back to the face before with **Continue with face**. In the Editor, the +
  replaces **New baseline**. In the Makeup Inspector it replaces **Reset
  baseline**, which deleted the saved face: that button is now only for a local
  video. The Video Analyser and the Ghostyle Projector do not use the faces, and
  their bar tells it.
- Ghostyle Showroom, the Ghostyle Editor and the Makeup Inspector ask **New
  face** or **It is me** when the model does not match the person in front of the
  camera, without the pattern, with the face in use. Before, a different person
  got “No match” in green, also without a Ghostyle.
- Makeup Inspector: a makeup step is not lost when a different tool changes the
  face in use. The inspector asks which face to use.
- A tool shows as muted what does not apply. Ghostyle Showroom: **Ranking** and
  **Customize Ghostyle** without a start reading, or with a face without start
  images. A click tells the reason. Makeup Inspector: without a baseline there
  is no “VALID DISTANCE 0.000”, and with a face from a different tool the status
  does not speak of a noise floor that it does not have. Saved Faces: no **Delete
  all data** when there is no data.
- On a phone, the bar of Ghostyle Showroom keeps one line.
- Each new face has a `source` in `gstmxx.faces.v1`: the tool, its version,
  camera or photo, automatic or by a person, the number of images and their
  spread.
- The browser deletes new faces, their start images and the captures of the
  Makeup Inspector after 24 hours. Saved Faces changes the time or keeps one
  face. Data that is already in a browser has no time limit.
- Makeup Inspector: a face that is deleted or changed in another window changes
  in the inspector too. After a local video, the camera has its saved baseline
  again. Before, the person had to take a new one.
- Ghostyle Editor: the lines of the brush and of the eraser stay with the
  Ghostyle on which the person drew them. Before, they were also on the next
  Ghostyle that the person selected. They are there again when the person
  selects the first one again.
- Three new Ghostyles from the history of dazzle makeup: `dazzle-broken-bridge`
  (CV Dazzle), `dazzle-false-jaw` (Juggalo makeup) and `dazzle-split-lines`
  (Pussy Riot makeup tutorial). `generator.inspiredBy` names the project and
  `generator.background` tells its history. The two fields are optional.
- Ghostyle Editor: a recorded video and a copied image have only the part of
  the camera picture that is in the frame. Before, with a zoom they had all of
  it, also the parts that the person did not see.
- Ghostyle Editor: after **Start reading**, the video has the face check in the
  top right corner, with the distance and the result in words. Without a
  reading the video has no result, and a message tells it. In Makeup mode the
  video does not have the Ghostyle, because the reading is the real face.
  `lab-js/face-check-canvas.mjs` draws the mark.
- About: a new section describes the Confidential Disclosure node of NINA. It
  has the band of the homepage on a cream ground. The style of the band moved
  from `styles/index.css` to `styles/editorial.css`, because About does not
  load the style of the homepage.
- Follow project updates (`fediverse.html`) is not a beta page now. Each account
  shows its three most recent posts, from `GET /api/fediverse`: **update the
  backend**. Without it the page says that the posts did not load, and the rest
  works.
- Follow project updates: **Follow** opens the account on the Fediverse server
  of the person. The page asks for the name of the server one time and keeps it
  in the browser. It sends no request to that server. **Copy address** is for
  the servers that do not have this function.
- Follow project updates: the accounts that repeat or select posts are not on
  the page. A new documentation page, Digest experiments
  (`docs/develop/digest-experiments.html`), has their addresses and rules.
- Ghostyle Editor: with **3D** on, the point near the pointer shows its number,
  and a click copies it for the JSON text. The points behind a turned face are
  ignored. The mesh does not show the points of the iris, which a Ghostyle
  cannot use.
- Ghostyle Editor: **Eraser** removes the paint of the Ghostyle and of the
  brush. A stroke of the eraser is a shape with `globalCompositeOperation:
  "destination-out"`, a new value of `ghostyle/1`. **Update the backend first**:
  copy `lab-js/ghostyle-format.mjs` to it, or it refuses these Ghostyles. The
  flat preview of a Ghostyle, in the upload dialog and in Ghostyle Transfer,
  now paints the face shape under the Ghostyle. The search of the Showroom does
  not change an eraser.
- Ghostyle Editor: zoom up to eight times with the wheel, two fingers or
  buttons, and **Hold (Space)** for a still picture, as in Ghostyle Projector.
  The reading continues on the held picture. A ring shows the size of the brush
  and of the eraser, which can now be 1 pixel.
- Ghostyle Editor: **Upload new Ghostyle** sends the Ghostyle to the review
  queue of the backend, with the brush lines, also on a phone. Before, the
  button **Upload** was for clips only. The dialog shows the pattern, the id
  and what the server gets. When a reviewer accepts a Ghostyle, `@ghostyles`
  announces it on the Fediverse: this needs the new version of the backend.
- Ghostyle Editor: a recorded clip replaces **Record 2s** with **Upload video**
  and **Discard video**. **Video receipts** opens the receipts.
- Ghostyle Editor: **Ghostyle colours** has a button for each colour of the
  pattern, and changes it on the camera and in the JSON. A change in
  `generator.palette` of a Fuzzer file did nothing, because that list is a
  record of the Fuzzer. Now it changes the shapes with that colour.
- Ghostyle Editor: the first change of a Ghostyle of the list makes a new one
  with its own id (`editor-` or `brush-`) and `generator.parent`. Before, the
  changed text kept the id and the origin of the first Ghostyle.
- Ghostyle Editor: help for makeup from the Showroom. The paint share is always
  visible. **Start reading** takes a clean reading, then the meter shows the
  distance while the person draws. **Makeup** uses the Ghostyle as a guide. The
  recognition model loads only after **Start reading**.
- Ghostyle files have lines of at most 72 characters: the points of a long
  shape are on many lines. Before, each shape was one line, up to 1900
  characters. The Editor wraps a longer text. The format `ghostyle/1` does not
  change. Copy `lab-js/ghostyle-format.mjs` to the backend.
- The clean reading, the meter and the paint share are modules that the two
  tools use (`lab-js/ghostmaxxing/baseline.js`, `meter.js`, `coverage.js`,
  `styles/reading-meter.css`). The Editor uses `occlusion.js` for its makeup guide.
- Data protection: a section about the people who send a Ghostyle.
- New Ghostyles have ids that a person can read: `showroom-quiet-falcon-42`,
  not `showroom-k3x9q2ab`. The origin stays. The list of words and its rules
  are in `lab-js/ghostyle-id.mjs`. The format `ghostyle/1`, the existing ids,
  the share links and `generator.parent` do not change.
- Publish: if the id is in use, the Showroom changes its number, also in the
  Ghostyles made from this one, and sends the Ghostyle again, five times at
  most (`lab-js/ghostmaxxing/publish.js`). The backend also refuses the ids of
  the review queue and of the site: update the two repositories together.
- Ghostyle Fuzzer: the id has the forced colour, `no-overlap` and the face
  zones of the recipe, such as `fuzz-three-bands-white-1`. Before, different
  recipes of one job gave the same id: the 275 trials of the Standard preset
  had 150 ids. The recipe ids and their hashes do not change.
- Ghostyle Fuzzer: the first seed of the presets, of the page and of
  `run-samples.sh` is 1, not 1000. To compare with an old job, set the seed
  to 1000.
- MCP server: `fuzzer_save_ghostyle` writes `<id>.json` in a folder for each
  recipe and seed. The file name was not the id.
- New prototype: Ghostyle Projector (`ghostyle-projector.html`,
  `lab-js/ghostyle-projector/`). A projector shows the points of the face
  mesh on a face, and a webcam on the projector finds the face. The page
  calibrates the two with 16 projected dots and a homography, sends no light
  to the eyes, and holds the picture with the Space key. "Simulate the
  projector" runs it without a projector. It does not show a Ghostyle yet. It
  has a guide (`docs/guides/ghostyle-projector.html`). It is not in the
  documentation directory, because it has no step picture. It is not in the
  menus, the sitemap, `web-files/` or the list of
  `install-client-interface.cjs`.
- Documentation index: each tool has its step picture beside it (pictures 54
  to 59 of the illustration census, and picture 11 for Makeup Lab). The
  primary tools are rows, not cards: the section title is the only difference
  between the two groups. The section titles are larger and lighter than the
  names of the tools. "Advanced tools" is "Secondary tools" in the
  documentation, the menus, the README and `llms.txt`. The address `/docs/#advanced` is the same.
- One version for the full package. The site, the Ghostyle Fuzzer, the browser
  extension, the MCP server, the scripts, the visual styleguide and the
  false-positive research had versions of their own (0.1.0 to 3.0.0). Now each
  one has the version of `package.json`. `npm version patch|minor|major`
  changes all the files, writes the heading here, and makes the commit and the
  tag (`scripts-dev/sync-version.cjs`). `npm run validate:version` checks it.
- "No face found" has one style: yellow and black stripes at 45 degrees
  (`--gm-no-face`, `styles/no-face.css`, `lab-js/no-face.mjs`). The homepage
  had cream stripes, the tools had grey stripes or a grey area, the fuzzer had
  green. The visual styleguide has the rules.
- Browser extension: the dark look of the tools, not the orange page. An error
  is red, not yellow. The status has the no-face stripes when the tab shows no
  face.
- Ghostyle Fuzzer: the web screen and the report use the tokens and the bar of
  the tools. There is one dark theme; the light theme is removed. The bar shows
  the job that runs. A moved identity is green and a lost face has the no-face
  stripes. On paper, the report keeps a white ground. Fixed: the bars of the
  results table were a thin line at the right.
- False-positive research: the figures use the tokens. The Ghostyles are
  black, with a solid, a dashed and a dotted line, not violet, blue and
  magenta.
- Ghostyle Transfer has a new method. It compares the two photos in OKLab on
  the UV map, with a search around each sample, and corrects the exposure,
  the white balance and the contrast of the painted photo. The paint has
  colours of a fixed list of 64 (`lab-js/ghostyle-transfer/palette.js`), and
  the shades of one stroke are one colour. The page has a fourth view,
  "Ghostyle without a face", and a list of the colours: one button removes
  all the areas of a colour. If the makeup stops the detection of the face in
  the painted photo, the tool uses the face position of the clean photo and
  says so. The default sensitivity is 60. The statuses "1 polygon ready to
  export" and "{count} polygons ready to export" are replaced.
- The six tools have the same bar at the top (`styles/tool-bar.css`), 42px
  high. The ghost replaces the house icon and links to the homepage. The Tools
  menu and the links to other tools are removed from the tools; the About
  dialog of Makeup Lab still lists them. The link to the guide moved from the
  bar into the page of Makeup Inspector, Video Analyser and Ghostyle Transfer.
- Makeup Inspector: the state of the measurement is in the bar, not over the
  camera image. Video Analyser: the name, the state and the language are in
  the bar. `lab-js/tool-nav.js` is removed.
- Visual styleguide 3.0.0: seven sections. The writing rules, the page text
  rules, the preview rules and the hosting rules are removed from it: they are
  in `tutorials/brand-voice.md` and `tutorials/seo.md`. The section about the
  dark tools described `styles/lab.css`, which is removed; two generated
  sections replace it, "Colours in each tool" and "Illustration census". The
  guide has the style rules of the illustrations.
- New script `scripts-dev/colour-inventory.cjs` (`npm run colours:inventory`,
  `npm run validate:colours`). It writes `styles/colour-inventory.json` and
  the generated sections of the styleguide.
- The colours of the tools are tokens in `styles/tokens.css`, section 5
  (`--gm-tool-*`). They replace the `--workshop-*` properties. The tools are
  dark green now, not dark brown: the ground is `--gm-green-night`, the panels
  are `--gm-green-deep`, the controls are `--gm-green` and the lines are
  `--gm-green-soft`. The site pages use `--gm-green-deep` where they used
  `--gm-green-night`.
- Video Analyser has the look of the other tools: the dark ground, panels with
  a line, mono labels. It was an orange page. The time of an event is a link
  in the text, not a button.
- Six step pictures in `images/home/`, one for each tool that had no picture.
  No page uses them yet. Each illustration has a number in the styleguide.
- Makeup Inspector: its stylesheet used ten custom properties that had no
  definition after `styles/lab.css` was removed. The page had an orange ground
  and dark text on dark panels. It uses the tool tokens now.
- Colours with a small difference are one colour: the creams are
  `--gm-cream`, the yellows are `--gm-yellow`, the two light greens of the
  tools are `#86e2b2`, and `--gm-soil` is `--gm-green-deep`.
- Font weights: 400, 550 and 700 only. 500 is now 400, 600 and 620 are now
  550, and 650 and above are now 700. `styles/vendor/README.md` lists the font
  files to add for the weight 550. Pink is the primary action and a highlight.
- A colour near a token is now the token, in the tools and in the site pages.

- A Ghostyle is now a JSON file (`ghostyle/1`) with data only: shapes on the
  468 points of the MediaPipe face mesh, each point with an optional offset in
  thousandths of the UV map, and Canvas 2D fills, strokes and gradients. The
  tools run no code from a Ghostyle. The format is in
  `lab-js/ghostyle-format.mjs` and in "Write a Ghostyle". There is no support
  for the JavaScript Ghostyles.
- The eyes and the mouth are always clear. The 2D drawing on face-api
  landmarks, the Ghostyle parameters, the licence and the name of a Ghostyle
  are removed. The id is the name.
- Kept three Fuzzer Ghostyles, converted to JSON without their measurement.
  Removed the other included Ghostyles.
- Ghostyle Showroom: **Invert** replaces the colour wheel. Ghostyle Editor: a
  JSON editor, and a brush that attaches each stroke to the face mesh and bakes
  the strokes to JSON. Ghostyle Transfer and the Ghostyle Fuzzer write JSON.
- `scripts-dev/validate-ghostyle.mjs` replaces `validate-plugin.js`.
- The MCP server in `agent/` is version 0.2.0.
- New page `face-recognition-problems.html`, "Problems of face recognition",
  in the Research menu. It has the sources that were on About: police in
  Europe, camera glasses and lobbying. About describes the project only.
- Homepage: the heading is the principle, "No one should be recognised
  automatically in public", with no actor and no link. The text below it says
  that a pattern that works on a face is a guide for real makeup.
  The opening comparison gives the painted part of the face (55% and 41%) and
  the aim of the least invasive makeup. The story has no context card and
  opens on its second card again. Its final card has four links that the page
  has nowhere else. The questions have the heading "FAQ", an icon each, and a
  new answer about model updates.
- `data-protection.html` has a table of contents in the right column.
- A Ghostyle has no `description`. `generator` is required: the `tool` that
  made the file, and optionally the `parent` Ghostyle and the `method`. The
  Ghostyle Fuzzer is version 1.4.0.
- Ghostyle Showroom, rebuilt:
  - The first screen says what the tool is for. The five frames of the
    reference reading are kept in the page as the start images.
  - Swipe left or **Next** shows the next Ghostyle, **Previous** goes back,
    🔍 opens a Ghostyle by id. The Showroom opens at the last Ghostyle.
  - The meter has the shape of the homepage meter and the colours of the
    results; the border of the camera image has the same colour. The meter
    shows the paint share of the face and the five directions tested.
  - **Ranking** measures the Ghostyles on the start images: the best result
    first, then the least paint.
  - Swipe right or **Customize Ghostyle**: the searches **Less paint** and
    **Colours** run on the start images, with a number of tests and the time
    they need. **Keep it** adds the new Ghostyle (`showroom-…`) to the list.
  - **Publish** sends a Ghostyle made with “Customize Ghostyle” to the server,
    where an administrator examines it. It sends no image and no descriptor.
  - **Copy** puts the id of the Ghostyle with the image. **Invert** and
    **Saved** are removed.

## 1.3.0 (20 December 2026)

- Rebuilt the Makeup Lab for live physical-makeup tests with numbered face
  references, an eight-second recognition history, and independent 2D and 3D
  landmark overlays. Lab and Realtime share local face references.
- Added the standalone Ghostyle Player with live previews, a JavaScript editor,
  a face-anchored brush that can generate reusable source, and composite clips.
- Added Ghostyle Transfer to extract a downloadable Ghostyle from a clean and
  painted photo, adjust sensitivity, and preview the result on another face.
- Organized the documentation around the two makeup labs and the three Ghostyle tools.
- Set the tool names: Makeup Lab, Makeup Inspector, Video Analyser, Ghostyle Player,
  Ghostyle Transfer, Ghostyle Fuzzer.
- Set the match threshold of the Makeup Lab to 0.60, the value of the other tools.
- Added the data protection page.
- Moved the maintainer and developer documents from `tutorials/` and
  `scripts-dev/README.md` into `/docs/develop/` and `/docs/maintain/`.
- Replaced the logo. The mark is a ghost with a band of makeup across one eye.
  `scripts-dev/build-logo.cjs` writes all logo files, the icons and the
  logotypes from one geometry.
- Changed the line below the site name to "Makeup that confuses face recognition".

## 1.1.0 (1 November 2026)

- Added the Docker-packaged Ghostyle Fuzzer, its browser interface, reproducible
  Ghostyle search recipes, comparison workflow, and detailed HTML reports.
- Added two measured, generated Ghostyles and expanded the fuzzer documentation
  with guidance for interpreting scores, pose coverage, and limitations.
- Reworked site navigation and project attribution, clarified the boundary
  between Ghostmaxxing and NINA's Ghòstati! initiative, and fixed the homepage
  carousel.
- Moved the supported runtime to Node.js 24, reduced dependencies, refreshed CI
  and Docker workflows, and expanded the generated code map.

## 1.0.0 (15 October 2026)

- Published the first stable release of the browser lab, documentation,
  Ghostyle interface, reference archive, and local analysis tools.
