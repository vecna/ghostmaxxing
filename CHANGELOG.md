# Changelog

## Unreleased

- A Ghostyle is now a JSON file (`ghostyle/1`) with data only: shapes on the
  468 points of the MediaPipe face mesh, each point with an optional offset in
  thousandths of the UV map, and Canvas 2D fills, strokes and gradients. The
  tools run no code from a Ghostyle. The format is in
  `lab-js/ghostyle-format.mjs` and in "Write a Ghostyle". There is no support
  for the JavaScript Ghostyles.
- The eyes and the mouth are always clear. The 2D drawing on face-api
  landmarks, the Ghostyle parameters, the licence and the name of a Ghostyle
  are removed. The id is the name.
- Kept three Fuzzer Ghostyles, converted to JSON without their measurement.
  Removed the other included Ghostyles.
- Ghostyle Showroom: **Invert** replaces the colour wheel. Ghostyle Editor: a
  JSON editor, and a brush that attaches each stroke to the face mesh and bakes
  the strokes to JSON. Ghostyle Transfer and the Ghostyle Fuzzer write JSON.
- `scripts-dev/validate-ghostyle.mjs` replaces `validate-plugin.js`.
- The MCP server in `agent/` is version 0.2.0.
- New page `face-recognition-problems.html`, "Problems of face recognition",
  in the Research menu. It has the sources that were on About: police in
  Europe, camera glasses and lobbying. About describes the project only.
- Homepage: the heading is the principle, "No one should be recognised
  automatically in public", with no actor and no link. The text below it says
  that a pattern that works on a face is a guide for real makeup.
  The opening comparison gives the painted part of the face (55% and 41%) and
  the aim of the least invasive makeup. The story has no context card and
  opens on its second card again. Its final card has four links that the page
  has nowhere else. The questions have the heading "FAQ", an icon each, and a
  new answer about model updates.
- `data-protection.html` has a table of contents in the right column.
- A Ghostyle has no `description`. `generator` is required: the `tool` that
  made the file, and optionally the `parent` Ghostyle and the `method`. The
  Ghostyle Fuzzer is version 1.4.0.
- Ghostyle Showroom, rebuilt:
  - The first screen says what the tool is for. The five frames of the
    reference reading are kept in the page as the start images.
  - Swipe left or **Next** shows the next Ghostyle, **Previous** goes back,
    🔍 opens a Ghostyle by id. The Showroom opens at the last Ghostyle.
  - The meter has the shape of the homepage meter and the colours of the
    results; the border of the camera image has the same colour. The meter
    shows the paint share of the face and the five directions tested.
  - **Ranking** measures the Ghostyles on the start images: the best result
    first, then the least paint.
  - Swipe right or **Make it yours**: the searches **Less paint** and
    **Colours** run on the start images, with a number of tests and the time
    they need. **Keep it** adds the new Ghostyle (`showroom-…`) to the list.
  - **Publish** sends a Ghostyle made with “Make it yours” to the server,
    where an administrator examines it. It sends no image and no descriptor.
  - **Copy** puts the id of the Ghostyle with the image. **Invert** and
    **Saved** are removed.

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
