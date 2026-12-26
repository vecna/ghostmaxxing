# ghostyles

The animal designs are `little-mouse.json` (whiskers and pink ears), `panda.json` (dark eye patches and pink cheeks) and `tiger.json` (orange and cream with dark stripes).

The dazzle designs are new patterns. Each one uses the method of a project of `../projects/PROJECTS.json`: it does not copy a look of that project. `generator.inspiredBy` has the slug of the project, and `generator.background` its history and what the pattern takes from it. `dazzle-broken-bridge.json` has converging stripes on the nose bridge (CV Dazzle), `dazzle-false-jaw.json` has black paint from the mouth down (Juggalo makeup), and `dazzle-split-lines.json` has lines that cross the nose and the mouth (Pussy Riot makeup tutorial). They have no `measured` field.

The 31 `science-*` files are test patterns, one for each experiment of `../tutorials/claude-opus-science.md`. That report has the result of each one with four recognition models. Many of them have no effect, and they are here to show that. `generator.tool` is `claude-opus-science`, `generator.method` is the thing that the experiment changes (`light-and-dark`, `colour`, `size-of-parts`, `painted-area`, `opacity`, `position`, `false-parts`, `shading`), and `generator.parent` is the pattern that a variant comes from. They have no `measured` field, because the results are for generated faces. If you change a shape, measure it again and correct the report.

This folder contains the Ghostyles that the site includes. Each Ghostyle is one JSON file in the format `ghostyle/1`: shapes on the points of the MediaPipe face mesh, with Canvas 2D fills, strokes and gradients. The tools read the data and run no code from it. The format is defined in `lab-js/ghostyle-format.mjs` and documented in `/docs/develop/ghostyle-authoring.html`.

The file name is the id of the Ghostyle with `.json`. Each file has an entry in `../ghostyles.json`. Check the folder and the list with `npm run validate:ghostyles`, or some files with `npm run validate:ghostyle -- ghostyles/<id>.json`.

A Ghostyle has no name and no description: its id identifies it, and its `generator` says which tool made it and from which Ghostyle.

The `fuzz-*` files were made by the Ghostyle Fuzzer (`npm run localfuzzer`) and converted from the JavaScript format. They have no `measured` field, because their earlier measurement painted over the eyes and the mouth, and the renderer now keeps those areas clear. Do not treat an `Escaped` result as proof of protection, anonymity, or transfer to an external recognition system.
