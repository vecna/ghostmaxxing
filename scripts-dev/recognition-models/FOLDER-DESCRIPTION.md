# scripts-dev/recognition-models

The recognition models that the maintenance scripts can use in addition to face-api. They answer one question: does a Ghostyle have an effect on other models too? `scripts-dev/false-positives.cjs --engine <id>`, `scripts-dev/ghostyle-fuzz.cjs` (`trial --engine <id>` and `models`) and the page of the Ghostyle Fuzzer use them. The tools and the site do not. Results: `/docs/develop/recognition-models.html`.

An engine is a detector and a recognition model that work together:

- `face-api`: the default, the model of the tools. Its files are in `lab-js/vendor/`.
- `yunet-sface`: YuNet (MIT licence) and SFace (Apache 2.0 licence), from OpenCV Zoo.
- `scrfd-arcface`: SCRFD 500MF and ArcFace MobileFaceNet, from the `buffalo_s` package of InsightFace. The licence permits non-commercial research only.

Limit: SCRFD with an input of 640 does not find a clean face that is wider than about half of the long side of the image. The measurements, the differences between the engines and a proposal for the web tools are in `tutorials/research-to-be-done.md`, section "Other recognition models in the web tools".

Files:

- `engines.mjs`: pure data. For each engine: its id, its names, its model files, the published threshold, the thresholds of the tables and the scale of the histograms.
- `onnx.mjs`: the ONNX engines in a browser. Pure functions: the output of the two detectors, non-maximum suppression, the selection of the face on the MediaPipe mesh, the alignment on five points, and the template of length 1. `createOnnxEngine` loads the models with `onnxruntime-web`, a development dependency.
- `models.mjs`: the model files on the disk, for Node.js: download, SHA-256 check, and the list of the models of a measurement. A file can be in `assets/` or in the folder of `RECOGNITION_MODELS_DIR`, where a download goes.
- `setup.mjs`: the command that downloads the files of one engine. Without an engine it prints the licences and downloads nothing.
- `models.lock.json`: the SHA-256, the licence and the sources of each file.
- `assets/`: the downloaded files. Git ignores it. Do not commit a model file, and do not put one on the site. The Dockerfile downloads YuNet and SFace to this folder of the image, with the SHA-256 of `models.lock.json`. Never put the files of InsightFace in the image.

Unit tests: `tests/unit/recognition-models.test.js`.
