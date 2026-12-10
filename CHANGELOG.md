# Changelog

## 1.3.0 (20 December 2026)

- Rebuilt the Makeup Lab for live physical-makeup tests with numbered face
  references, an eight-second recognition history, and independent 2D and 3D
  landmark overlays. Lab and Realtime share local face references.
- Added the standalone Ghostyle Player with live previews, a JavaScript editor,
  a face-anchored brush that can generate reusable source, and composite clips.
- Added Ghostyle Transfer to extract a downloadable Ghostyle from a clean and
  painted photo, adjust sensitivity, and preview the result on another face.
- Organized the documentation around the two makeup labs and the three Ghostyle tools.
- Set the tool names: Makeup Lab, Makeup Inspector, Video Analyser, Ghostyle Player,
  Ghostyle Transfer, Ghostyle Fuzzer.
- Set the match threshold of the Makeup Lab to 0.60, the value of the other tools.
- Added the data protection page.
- Moved the maintainer and developer documents from `tutorials/` and
  `scripts-dev/README.md` into `/docs/develop/` and `/docs/maintain/`.
- Replaced the logo. The mark is a ghost with a band of makeup across one eye.
  `scripts-dev/build-logo.cjs` writes all logo files, the icons and the
  logotypes from one geometry.
- Changed the line below the site name to "Makeup that confuses face recognition".

## 1.1.0 (1 November 2026)

- Added the Docker-packaged Ghostyle Fuzzer, its browser interface, reproducible
  Ghostyle search recipes, comparison workflow, and detailed HTML reports.
- Added two measured, generated Ghostyles and expanded the fuzzer documentation
  with guidance for interpreting scores, pose coverage, and limitations.
- Reworked site navigation and project attribution, clarified the boundary
  between Ghostmaxxing and NINA's Ghòstati! initiative, and fixed the homepage
  carousel.
- Moved the supported runtime to Node.js 24, reduced dependencies, refreshed CI
  and Docker workflows, and expanded the generated code map.

## 1.0.0 (15 October 2026)

- Published the first stable release of the browser lab, documentation,
  Ghostyle interface, reference archive, and local analysis tools.
