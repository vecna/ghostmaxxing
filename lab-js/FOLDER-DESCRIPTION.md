# lab-js

The browser modules run directly as ES modules.

- `workshop/` runs the Makeup Lab. Its recognition rules and eight-second history accept explicit inputs for unit tests. Its UI renders those results and switches landmark overlays.
- `ghostyle-player/` runs the Ghostyle Editor: it loads the JSON Ghostyles of the list, edits and checks drafts, paints them on the MediaPipe mesh of the camera, and runs the brush, which attaches each stroke point to the nearest mesh point with an offset.
- `ghostmaxxing/` runs Ghostyle Showroom (`/ghostyle-showroom.html`): a clean baseline whose frames stay in the page as the start images, then one Ghostyle at a time (swipe left for the next one, right for “Make it yours”), a reading against the 0.60 threshold, the paint share and the head directions, a makeup guide, a ranking and two searches on the start images, and Publish to the review queue of the backend. `main.js` wires the page. `deck.js` and `swipe.js` hold the list and the gesture, `reading.js` and `occlusion.js` the reading, `coverage.js` the paint share, `pose.js` the head direction, `images.js` the start images and the bench that measures a Ghostyle on them, `search.js` the searches “Less paint” and “Colours”, `results.js` the ranking of the session, `api.js` the list API (`../gstmxx-backend/docs/api/ghostyles.openapi.yaml`) and Publish, `share.js` the share link. It reuses the Player's catalog and preview and Realtime's baseline collector.
- `ghostyle-transfer/` aligns still photos on the canonical face mesh, traces changed color regions and exports a JSON Ghostyle. It uses the shared face archive for optional Lab references.
- `face-archive.js` stores numbered 128-dimensional face references shared by Lab and Realtime. `realtime/` manages a calibrated comparison session.
- `loader.js` and `video-loader/` run repeatable measurements on locally selected videos.
- `ghostyle-format.mjs` defines the JSON Ghostyle format: the check, the points with offsets, and the painting of the shapes on the UV texture. It also runs in Node for the validator and the fuzzer. `ghostyle3d-uv-renderer.js` puts the texture of a Ghostyle onto a live mesh and keeps the eyes and the mouth clear.
- `workshop/media.js`, `workshop/overlays.js`, `upload-consent.js`, and `i18n.js` provide shared browser media, overlays, clip consent, and translations.
