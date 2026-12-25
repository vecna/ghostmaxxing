# scripts-dev/recognition-models

The recognition models that the maintenance scripts can use in addition to face-api. They answer one question: does a Ghostyle have an effect on other models too? `scripts-dev/false-positives.cjs --engine <id>` and `scripts-dev/ghostyle-fuzz.cjs models` use them. The tools and the site do not. Results: `/docs/develop/recognition-models.html`.

An engine is a detector and a recognition model that work together:

- `face-api`: the default, the model of the tools. Its files are in `lab-js/vendor/`.
- `yunet-sface`: YuNet (MIT licence) and SFace (Apache 2.0 licence), from OpenCV Zoo.
- `scrfd-arcface`: SCRFD 500MF and ArcFace MobileFaceNet, from the `buffalo_s` package of InsightFace. The licence permits non-commercial research only.

Files:

- `engines.mjs`: pure data. For each engine: its id, its name, its model files, the published threshold, the thresholds of the tables and the scale of the histograms.
- `onnx.mjs`: the ONNX engines in a browser. Pure functions: the output of the two detectors, non-maximum suppression, the selection of the face on the MediaPipe mesh, the alignment on five points, and the template of length 1. `createOnnxEngine` loads the models with `onnxruntime-web`, a development dependency.
- `models.mjs`: the model files on the disk, for Node.js: download, SHA-256 check, and the list of the models of a measurement.
- `setup.mjs`: the command that downloads the files of one engine. Without an engine it prints the licences and downloads nothing.
- `models.lock.json`: the SHA-256, the licence and the sources of each file.
- `assets/`: the downloaded files. Git and Docker ignore it. Do not commit a model file, and do not put one on the site or in the Docker image.

Unit tests: `tests/unit/recognition-models.test.js`.
