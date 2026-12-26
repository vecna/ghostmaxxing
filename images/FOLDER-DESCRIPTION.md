# images

This folder contains static image assets used by the public pages, lab-adjacent demos, logo specimen page, social previews, and report pages.

The social cards are in `social/`. The nested folders split reusable brand/logo files, homepage process illustrations, Ghostutter shard art, surveillance icon sets, editorial motifs, report illustrations, and social profile/header media.

`projects/` contains normalized documentary images for the complementary-projects table. These remain third-party works: source, credit, and rights-review information are recorded in `projects/PROJECTS.json` and must be checked before deployment.

`home/` also has one step picture for each other tool: `how-inspect.svg` (Makeup Inspector), `how-showroom.svg` (Ghostyle Showroom), `how-edit.svg` (Ghostyle Editor), `how-transfer.svg` (Ghostyle Transfer), `how-video.svg` (Video Analyser) and `how-fuzz.svg` (Ghostyle Fuzzer). The documentation index (`docs-src/en/index.body.html`) shows them beside the tools, with `how-paint.svg` for Makeup Lab. The visual styleguide has the rules of a step picture and the number of each file.

`home/` contains the square, stylised face sequence used by the About page, the Makeup Lab link and the documentation index: local baseline, visible intervention, and optional upload. These are painted standalone SVGs loaded through `<img>`, so their palette is embedded rather than inherited from page CSS. Keep the three files visually coherent and language-independent. `home/camera-glasses.svg` is the homepage copy of `illustrations/02-villain-glasses-transparent.svg`. The client installer copies `images/` and omits the illustration sources.

`home/story/` holds the eight cards of the homepage story carousel. Six are photographs put through the lab by `node scripts-dev/lab-capture.cjs render --baseline <photo> ...`, so the detection box and the Ghostyle are drawn by the lab rather than painted on afterwards, and the clean and Ghostyle frames of a pair are the same frame. Two are painted SVGs, `ghostyle-1.svg` and `ghostyle-3.svg`: a face outline on cream carrying a pattern and no photograph, which is why they have no skin tone and need no AI Gen label. The numbers quoted in the captions are typed into `index.html` by hand from what `lab-capture.cjs measure` printed; there is no data file behind the carousel, because the cards are chosen rather than generated. Replacing a card means overwriting the file of the same name and correcting its caption. The context card that opens the carousel has no file here: it uses `icons/webp/cam-street.webp`. `home/workshop.jpg` is the optional photograph of the workshop row on the homepage; it is not in the repository until a photograph with the permission of the people in it is added.

`various/claude-opus-science-patterns.webp` shows the 31 `science-*` Ghostyles on one generated face, for `../tutorials/claude-opus-science.md`. The numbers in it come from that report: make the picture again if they change.

Image binaries are excluded from code2prompt because uploading SVG, PNG, and WebP assets is usually not useful for chatbot code review. The folder descriptions in this tree are included so the chatbot still receives asset intent, usage, and ownership context.
