# lab-js

The browser modules run directly as ES modules.

- `workshop/` runs the Makeup Lab. Its recognition rules and eight-second history accept explicit inputs for unit tests. Its UI renders those results and switches landmark overlays.
- `ghostyle-player/` runs the Ghostyle Editor: it loads the JSON Ghostyles of the list, edits and checks drafts, paints them on the MediaPipe mesh of the camera, and runs the brush, which attaches each stroke point to the nearest mesh point with an offset.
- `ghostmaxxing/` runs Ghostyle Showroom (`/ghostyle-showroom.html`): a clean baseline, then one Ghostyle at a time with swipe to save or skip, a reading against the 0.60 threshold, an invert button and a makeup guide. It reuses the Player's catalog and preview, Realtime's baseline collector, and loads further Ghostyles from the list API described in `docs/api/ghostyles.openapi.yaml`.
- `ghostyle-transfer/` aligns still photos on the canonical face mesh, traces changed color regions and exports a JSON Ghostyle. It uses the shared face archive for optional Lab references.
- `face-archive.js` stores numbered 128-dimensional face references shared by Lab and Realtime. `realtime/` manages a calibrated comparison session.
- `loader.js` and `video-loader/` run repeatable measurements on locally selected videos.
- `ghostyle-format.mjs` defines the JSON Ghostyle format: the check, the points with offsets, and the painting of the shapes on the UV texture. It also runs in Node for the validator and the fuzzer. `ghostyle3d-uv-renderer.js` puts the texture of a Ghostyle onto a live mesh and keeps the eyes and the mouth clear.
- `workshop/media.js`, `workshop/overlays.js`, `upload-consent.js`, and `i18n.js` provide shared browser media, overlays, clip consent, and translations.
