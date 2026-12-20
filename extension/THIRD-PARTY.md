# Third-party library

The package has one third-party library. Its files are the release files, without a change.

| Library | Version | Licence | Release | Source |
|---|---|---|---|---|
| MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), copyright The MediaPipe Authors | 0.10.35 | Apache License 2.0, text in `licenses/Apache-2.0.txt` | https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz | https://github.com/google-ai-edge/mediapipe/tree/v0.10.35 |

| File in the package | File in the release | SHA-256 |
|---|---|---|
| `vendor/mediapipe/vision_bundle.mjs` | `package/vision_bundle.mjs` | `55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe` |
| `vendor/mediapipe/wasm/vision_wasm_internal.js` | `package/wasm/vision_wasm_internal.js` | `e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c` |
| `vendor/mediapipe/wasm/vision_wasm_internal.wasm` | `package/wasm/vision_wasm_internal.wasm` | `6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc` |

The face model is data, not code, and it is not in the package. The popup downloads `face_landmarker.task` from `https://ghostmaxxing.vecna.eu/lab-js/vendor/face_landmarker.task`. It is a copy of the MediaPipe Face Landmarker model (float16, version 1) from `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`, SHA-256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.

`third-party.json` has the same facts for `scripts-dev/extension-build.cjs`, which refuses a file with a different SHA-256.
