# slides

Slide decks for talks about Ghostmaxxing. A deck is one Markdown file. `npm run slides` builds one HTML page from it. The site serves the page at `/slides/<name>.html`.

The pages use reveal.js. A copy is in `vendor/reveal/`: a deck makes no request to a third party. The fonts, the colours, the no-face stripes and the face check come from `styles/`.

## Files

| File | Content | Edit it? |
|---|---|---|
| `40c3.md` | The talk at 40C3, Hamburg, 28 December 2026: 27 main slides for 30 minutes, with deep-dive slides and the notes of the speaker | Yes |
| `40c3.html` | The built page of `40c3.md` | No. Run `npm run slides` |
| `40c3/` | The pictures of the deck, see below | Yes |
| `template.html` | The page around the slides: metadata, stylesheets, scripts, the pager | Yes |
| `slides.css` | The look of the slides. It uses the tokens of `styles/tokens.css` and defines no colour | Yes |
| `slides.js` | Starts reveal.js, sets the keys of the speaker and writes the number of the slide | Yes |
| `vendor/reveal/` | reveal.js 6.0.2, not changed. `vendor/reveal/README.md` has the source and the checksums | No |

`scripts-dev/slides-build.cjs` builds the pages. Its guide is in `docs-src/en/maintain.body.html`, section `slides-build`.

## The format of a deck

```markdown
---
title: The title of the page
description: One sentence for search engines and previews
footer: The short text at the bottom of each slide
---

<!-- .slide: class="dark" data-section="The tools" -->

## The title of a main slide

- A list is shown complete. No item appears later.

Note:
The notes of the speaker. The audience does not see them.

--

<!-- .slide: class="deep cream" -->

## A deep-dive slide, below the main slide

---

## The next main slide
```

- A line with `---`, with an empty line before and after, starts the next **main slide**.
- A line with `--` starts a **deep-dive slide** below the main slide. Give it the class `deep`.
- `Note:` starts the notes of the speaker.
- `<!-- .slide: ... -->` gives attributes to the slide. The classes `dark`, `night`, `cream` and `ink` set the ground. No class: the orange ground. `data-section` is the part of the talk: the pager shows it until a slide has a new one.
- `<!-- include: 40c3/figures/name.svg -->`, alone on a line, puts the file in the page. Use it for an SVG that needs the fonts or `currentColor` of the page.
- HTML is permitted. Do not put an empty line inside an HTML block: Markdown ends the block there.
- The classes for the layout are in `slides.css`: `cols`, `cards`, `card`, `panel`, `frame`, `phones`, `faces`, `flow`, `fact`, `mbars`, `trio`, `tag`, `meta`, `lead`, `mid`, `small`, `source`, `qr`, and `card--qr` with `qr-plain` and `qr-link` for a card with a QR code and its full link.
- A link to a page that is not the deck has `target="_blank" rel="noopener noreferrer"`. A link to a tool or to a guide of this site is relative (`../lab.html`, `../docs/guides/lab.html`): it also works on a local server. In a label (`meta`), a link to a file has the class `file`: the name keeps its small letters.

A path in a deck is relative to `slides/`: `40c3/shots/name.jpg`, or `../images/...` for a file of the site. The build stops if a file does not exist.

## The keys of the speaker

| Key | Action |
|---|---|
| Right arrow, Space, Page Down, N | The next main slide |
| Left arrow, Page Up, P | The main slide before |
| Down arrow, Up arrow | The deep-dive slides below the main slide |
| S | The notes of the speaker, the next slide and a clock, in a second window |
| Esc or O | All the slides |
| F | Full screen |

A remote control for presentations sends Page Down and Page Up: it moves on the main slides only.

The pager at the bottom left shows the number of the main slide, the number of main slides and the part of the talk: `7 / 27 · Workshops`. A deep-dive slide has the number of its main slide and its own: `7.1`. A frame beside the number says how many deep-dive slides are below.

The address has the number of the main slide: `/slides/40c3.html#/14` opens slide 14.

To print a deck or to save it as PDF, open `/slides/40c3.html?print-pdf` in Chromium and print.

## The pictures of `40c3/`

| Folder | Content | Source |
|---|---|---|
| `photos/` | Photographs and one poster of the Ghòstati! workshops, and one animation of Makeup Lab at a workshop | The repository of the site of NINA's Universal Union (`vecna/sito-sindacato`). The animation is the one at the end of the HackerNoon article about Ghostmaxxing, changed to WebP |
| `shots/` | Pictures of the tools. `showroom-*` are a phone screen of 390 × 844. `face-*` are cut from them | The tools of this repository, in headless Chrome with the test camera `tests/fixtures/mock-face.y4m` and the test video `tests/fixtures/my-moving-face.mp4`. The faces in `ghostyle-transfer.jpg` are the AI-generated faces of `tests/fixtures/synthetic-faces/` |
| `shots/fuzzer-*` | The page and the report of the Ghostyle Fuzzer | `npm run localfuzzer` with the test video, Quick preset, face-api, on 27 December 2026 |
| `figures/` | Four icons of the Confidential Disclosure page | The site of NINA's Universal Union |
| `qr/` | QR codes of the links on the slides, in ink on cream. `disclosure.svg` has the address of the Confidential Disclosure channel with its context: make it again when the context changes | Made with the Python package `segno`: `segno.make(url, error='m').save(file, scale=10, border=2, dark='#0a0a08', light='#fff1cf', xmldecl=False, svgns=True, nl=False)` |
| `art/` | Two files of `illustrations/` | A copy: `install-client-interface.cjs` does not copy `illustrations/` to the site |

Rules for a new picture:

- A reading on a slide (a distance, a result, a share of paint) is a measurement: take the picture from the tool, do not draw it.
- A reading from a camera changes from frame to frame. Before you take a picture of the Ghostyle Showroom, read the result for 30 seconds or more. Take a frame with a result that is frequent, not a rare one. For the ranking, select “Measure all” first: a row that says “Camera only” is one reading. A number in the text of a slide comes from a page of the documentation or from a source that the slide names.
- Use a photograph of a person only with the permission of that person (`tutorials/brand-voice.md`, section 6).
- Do not copy a questionnaire, an Onion Service address or security instructions of NINA into a slide: link to the page of NINA.
- Follow the visual styleguide for a new drawing.
