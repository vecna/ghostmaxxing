# data

This folder contains runtime data assets.

`face_canonical_uv.json` stores canonical face UV coordinate data used by the 3D/MediaPipe rendering path to align texture or mesh-related Ghostyle effects to facial landmarks.

`camera-facts.json` supplies the fact copy loaded by the interactive example in `visual-styleguide.html` through `pages-js/camera-stage.js`.

The face sets and the results of the false-positive analysis are not in this folder. They are in the backend repository (`gstmxx-backend`, `storage/research/false-positives/<version>/`), and the backend serves the synthetic ones at `/api/research/`. Do not put pictures of faces in `data/`: the whole folder is published with the site.

The JSON data is excluded from code2prompt because it is large structured geometry data. Source files that consume it remain included where appropriate.
