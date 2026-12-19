# scripts-dev/false-positives

Support files of `scripts-dev/false-positives.cjs`, the false-positive analysis: the distance between different faces under face-api, clean and with a Ghostyle, and the effect of the gallery size. The method page is `/research-false-positives.html`. The face sets and the results are not in this repository: they are in `gstmxx-backend`, `storage/research/false-positives/<version>/`, and the backend serves the synthetic ones to the method page at `/api/research/false-positives/<version>/`. `tutorials/face-sets.md` in the backend gives the format of a face set.

- `harness.html`, `harness.js` — the page that Playwright drives. No lab UI. It exposes `window.fp` (`init`, `probe`, `measure`) and uses the lab's vendored face-api, MediaPipe and `ghostyle3d-uv-renderer.js`. It paints a Ghostyle on a still image and measures the result like the Ghostyle Fuzzer.
- `stats.mjs` — pure functions, no file and no browser: the search of a probe in the gallery, the four results of a search, false match rates, the relation with the gallery size, the paired changes, the principal components for the map. Unit tests: `tests/unit/false-positives-stats.test.js`.
- `figures.mjs` — the figures of the page as SVG text: distance histograms, result bars, pose grid, gallery-size lines, descriptor map. The colours are fixed for each thing.
- `page.cjs` — builds `research-false-positives.html` from `results.json`. It copies the site header and footer from `data-protection.html`. Each number and each sentence that depends on a result comes from the results file.
- `synthetic/` — makes the placeholder face set of version 0.1 with a StyleGAN2 generator. See `synthetic/README.md`. It needs Python with PyTorch, and weights that are not in the repository.
