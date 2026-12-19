# data

This folder contains runtime data assets.

`face_canonical_uv.json` stores canonical face UV coordinate data used by the 3D/MediaPipe rendering path to align texture or mesh-related Ghostyle effects to facial landmarks.

`camera-facts.json` supplies the fact copy loaded by the homepage camera-field interaction in `pages-js/index.js`.

`false-positives/` holds the face sets and the results of the false-positive analysis, one folder for each version. See `false-positives/FOLDER-DESCRIPTION.md`. Version 0.1 has generated faces only.

The JSON data is excluded from code2prompt because it is large structured geometry data. Source files that consume it remain included where appropriate.
