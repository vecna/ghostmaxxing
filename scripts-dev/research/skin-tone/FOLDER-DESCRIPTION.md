# scripts-dev/research/skin-tone

The scripts of one experiment: does the contrast between the skin and the paint change the result, when the shapes are the same? The report is `tutorials/research-skin-tone.md`. The tools and the site do not use this folder. It works with generated faces only: `skin-tone.mjs` refuses a face list that does not have `"synthetic": true`, because `measure` writes the templates of the clean images to the work folder.

Files:

- `skin-core.mjs`: pure functions. The L* of the skin, the change of its lightness, the Ghostyles with greys at a fixed difference of L*, the bands, the rules for the faces, and the statistics with the face as the unit. The skin levels, the differences and the bands are constants at the top.
- `harness.html`, `harness.js`: the page that Playwright drives. It paints with the renderer of the tools, and it measures one canvas with the three engines of `scripts-dev/recognition-models/`.
- `skin-tone.mjs`: the command line. `list`, `look`, `skin`, `select`, `measure` and `pictures`.
- `faces.py`: the skin masks (`masks`), the search for dark skin in the generator (`screen`) and the new faces (`render`). It uses the stages of `scripts-dev/false-positives/synthetic/generate-faces.py`.
- `analyse.mjs`: reads the measurements and writes the results and the tables of the report.
- `excluded.json`: the faces that a check by eye removed before the measurement, with the reason.
- `results/`: `results.json` has each summary with its interval, for each engine separately. `faces.csv` has one row for each face, skin level, engine and rule of colours. The two files have no descriptor.

Unit tests: `tests/unit/research-skin-tone.test.js`. They need no model file and no browser.

## Run it

The work folder is `scratch/research/skin-tone/`, which Git ignores. The backend repository must be beside this one. Each command can start again: it keeps the files and the lines that are there. After you change a constant, a rule for a mask or the harness, delete the files that depend on it.

```bash
S=scripts-dev/research/skin-tone
W=scratch/research/skin-tone
pip install torch numpy pillow facexlib
node scripts-dev/recognition-models/setup.mjs yunet-sface scrfd-arcface

# 1. The skin of face set 0.1, and the faces of experiment A
node $S/skin-tone.mjs list
python3 $S/faces.py masks --faces $W/faces-v0.1.json --parser <parsing_bisenet.pth>
node $S/skin-tone.mjs skin --faces $W/faces-v0.1.json --output $W/skin-v0.1.json
node $S/skin-tone.mjs select --faces $W/faces-v0.1.json --skin $W/skin-v0.1.json --experiment a --count 24 --output $W/sample-a.json

# 2. New faces for experiment B
python3 $S/faces.py screen --weights <stylegan2-512.pt> --output $W/seeds.json
python3 $S/faces.py render --weights <stylegan2-512.pt> --seeds $W/seeds.json --output $W/faces-new.json
python3 $S/faces.py masks --faces $W/faces-new.json --parser <parsing_bisenet.pth>
node $S/skin-tone.mjs skin --faces $W/faces-new.json --output $W/skin-new.json
node $S/skin-tone.mjs select --faces $W/faces-new.json --skin $W/skin-new.json --experiment b --count 15 --output $W/sample-b.json

# 3. Measure. Two processes can work together: --shard 1/2 and --shard 2/2
node $S/skin-tone.mjs measure --faces $W/sample-a.json --experiment a
node $S/skin-tone.mjs measure --faces $W/sample-b.json --experiment b

# 4. Results and tables
node $S/analyse.mjs
```

## Files that are not in the repository

- The StyleGAN2 weights: read `scripts-dev/false-positives/synthetic/README.md`.
- The face parsing model, 53 MB: `https://github.com/xinntao/facexlib/releases/download/v0.2.0/parsing_bisenet.pth`. It was trained on photos of real persons. `faces.py` checks its SHA-256 before it loads it, because the file is a pickle.
- Optional, for speed: the WASM files of TensorFlow.js. face-api runs on WebGL, which is slow without a graphics card. Get the `.wasm` files of `@tensorflow/tfjs-backend-wasm` 4.22.0 from npm in a folder outside this repository, and add `--tfjs-wasm <folder>` to `look`, `skin`, `measure`, `pictures`, `screen` and `render`. The version must be the one in `lab-js/vendor/face-api.js`.
- The generated faces, the masks and the measurements stay in the work folder.
