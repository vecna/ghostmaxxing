# tests/unit

This folder contains Vitest unit tests for the browser modules in `lab-js/`.

The tests cover camera setup, local storage, DOM helpers, rendering utilities, engine behavior, MediaPipe loop logic, Ghostyle loading, upload consent and export helpers.

Unit tests normally use one test file per production file. A small number of older, unusually large modules keep a second test file because their scenarios require incompatible hoisted module mocks; each such file carries a comment explaining that isolation boundary. Mocks stay beside the test that owns them: sharing `vi.mock()` declarations through a global include would make every test load the same dependency graph, hide its actual collaborators, and prevent those isolated mock configurations. Reusable data or DOM builders may still be shared when they do not alter module loading.

Tests assert each behavior at its public boundary. Branch cases are kept only when they produce a distinct result or side effect; tests are not added solely to execute the same source line again.

For page output, test controls, attributes, values and translation keys instead of exact sentences. File formats, identifiers and machine-readable status values remain part of the behavior.

These files are excluded from code2prompt because they are test implementation detail, but the top-level tests folder summary tells the chatbot the unit test suite exists and how it is run.

`mark-ai-images.test.js` uses temporary images to verify visible JPEG/PNG marking, byte-preserving repeat runs, dry-run and error handling. It imports the maintainer tool from `scripts-dev/` and uses the existing node-canvas dependency.

`false-positives-stats.test.js` tests the pure statistics of the false-positive analysis (`scripts-dev/false-positives/stats.mjs`) on a small set of invented descriptors: the four results of a search, the search in the gallery, the relation between the false match rate and the gallery size, the rules of the engine, the calibrated threshold, and the summary of a full analysis.

`ghostyle-fuzz-models.test.js` tests `ghostyle-fuzz.cjs models`: the count of the recognised poses with the threshold of each model, the list of the Ghostyles, the refused options, and which measurement the report uses. It needs no model file.

`recognition-models.test.js` tests the engines of `scripts-dev/recognition-models/` with invented model output: the detections, the selection of the face on the mesh, the alignment, the templates of length 1, the download with its SHA-256 check, and the refusal to measure real persons with an engine that is not face-api. It needs no model file.

`extension-frames.test.js` tests the pure rules of the research browser extension (`extension/lib/frames.js`): the same constants, cut and head angles as the Ghostyle Fuzzer, which faces of a capture are new, the slots of the popup, and the manifest with `source: "film"`. `extension-build.test.js` tests the package (`scripts-dev/extension-build.cjs`): the permissions of the manifest, the official MediaPipe files, the colours against `styles/tokens.css`, and a zip that is the same each time.

`workshop-media.test.js` tests `lab-js/workshop/media.js` with test doubles: the load of the face models, the start and the stop of the camera, the GPU to CPU fallback of the 3D face mesh, the clip recording, the order of the overlay layers, the part of the picture that an image or a video has, and the delivery of a file by clipboard, share or download. `realtime-gallery.test.js` has its own in-memory IndexedDB, because the project adds no test dependency. It reads each exported ZIP and checks the names, the bytes, the checksums and the dates.

`ghostyle-format.test.js` tests the JSON Ghostyle format of `lab-js/ghostyle-format.mjs`: the check with its messages, the points with offsets, the nearest point, the text layout, and the calls that painting a Ghostyle makes on a recording 2D context. `ghostyle3d-uv-renderer.test.js` paints Ghostyles with the real UV atlas and checks that the eyes and the mouth stay clear. `ghostyle-format-backend-copy.test.js` checks that `../gstmxx-backend/lib/ghostyle-format.mjs` is the same file as the frontend module; it is skipped when the backend is not beside this repository.

`ghostyle-id.test.js` tests the ids of new Ghostyles (`lab-js/ghostyle-id.mjs`) and the list of words: the sizes, the form of the words, words that differ by one letter, and words that must not be in the list. `ghostmaxxing-publish.test.js` tests how the Showroom and the Editor send a Ghostyle again with another number when its id is in use.

`ghostyle-player.test.js` tests the modules of the Ghostyle Editor (`lab-js/ghostyle-player/`): the list, the JSON text and its colours, the colours of the shapes and of `generator.palette` with `@napi-rs/canvas`, the new Ghostyle that a change makes, the brush and the eraser. `ghostyle-player-view.test.js` tests the zoom of the picture, the part of it in the frame and the number of the mesh point near the pointer.

`face-archive.test.js` tests the saved faces: numbers, face in use, names, time limit, older records. `person-check.test.js` tests the rule that finds a different person in front of the camera, and the question about the face. `saved-faces.test.js` tests the double click and the second to cancel, the sentences about the data, the link in the bar and the file of a face.

`face-images.test.js` tests PNG storage and reading, encoding and database failures, and removal of images without a saved face.

`ghostmaxxing-baseline.test.js` tests what the clean reading of the Showroom and the Editor tells the person when it does not succeed. `ghostmaxxing-coverage-pose.test.js` tests the paint share and the head direction of the Showroom on drawn layers and on the canonical face. `ghostmaxxing-search.test.js` tests the statuses, the scores, the variants and the two searches with a fake measurement, the Ghostyle that a search makes, and the order of the ranking. `ghostmaxxing-images.test.js` tests the start images and the bench with `@napi-rs/canvas`.

`ghostyle-transfer.test.js` tests the modules of Ghostyle Transfer (`lab-js/ghostyle-transfer/`) on drawn faces: the list of 64 colours, the comparison on the UV map with a face that moved, the correction of the light, the paint areas and the join of shades, the polygons with holes, the limits of the Ghostyle format, and the flat face shape with `@napi-rs/canvas`.

`face-check-canvas.test.js` tests the face check that `lab-js/face-check-canvas.mjs` draws on a video. `face-check.test.js` tests the face check of `lab-js/face-check.mjs` and `styles/face-check.css`: the approximate detection is done only when the standard detection finds no face and the second model, if there is one, sees a face, the state of the mark for each status, the sentence of each state in the three languages, and the rules of the style (no result colour in a square, no stripes in the circle, the result colours defined one time).

`ghostyle-projector.test.js` tests the modules of the Ghostyle Projector prototype (`lab-js/ghostyle-projector/`): the homography fit and the removal of a bad pair, the grid of calibration dots, the search for a dot in two frames, and the picture of the projector with `@napi-rs/canvas` (mesh points, contours, black on the eyes, the mark of a held picture).

`fediverse.test.js` tests `pages-js/fediverse.js`, the script of the Follow project updates page: the server name in the text that a person writes, the address of the Follow link, and the recent posts of an account.

`face-check-gif.test.js` tests the animated face check of `images/social/`: each file is a GIF of the documented size that plays in a loop, and the source page `scripts-dev/face-check-gif.html` has the two steps and no distance.

`research-match-threshold.test.js` tests the research on the match threshold (`scripts-dev/research/match-threshold/`): the threshold for a false match rate and its interval over the identities, the effect of a pattern, the comparison of two orders and of two groups, and the selection of the frames of a video. It also checks that no descriptor of a real person goes to the disk, that the published results have no value for one person, and that the tables of the report come from the saved results.
