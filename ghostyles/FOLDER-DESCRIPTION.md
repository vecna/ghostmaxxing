# ghostyles

The animal designs are `little-mouse.json` (whiskers and pink ears), `panda.json` (dark eye patches and pink cheeks) and `tiger.json` (orange and cream with dark stripes).

This folder contains the Ghostyles that the site includes. Each Ghostyle is one JSON file in the format `ghostyle/1`: shapes on the points of the MediaPipe face mesh, with Canvas 2D fills, strokes and gradients. The tools read the data and run no code from it. The format is defined in `lab-js/ghostyle-format.mjs` and documented in `/docs/develop/ghostyle-authoring.html`.

The file name is the id of the Ghostyle with `.json`. Each file has an entry in `../ghostyles.json`. Check the folder and the list with `npm run validate:ghostyles`, or some files with `npm run validate:ghostyle -- ghostyles/<id>.json`.

A Ghostyle has no name and no description: its id identifies it, and its `generator` says which tool made it and from which Ghostyle.

The `fuzz-*` files were made by the Ghostyle Fuzzer (`npm run localfuzzer`) and converted from the JavaScript format. They have no `measured` field, because their earlier measurement painted over the eyes and the mouth, and the renderer now keeps those areas clear. Do not treat an `Escaped` result as proof of protection, anonymity, or transfer to an external recognition system.
