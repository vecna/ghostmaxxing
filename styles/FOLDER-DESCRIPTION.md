# styles

This folder contains the design system and page styling for the static Ghostmaxxing site. The CSS is intentionally layered: a single shared stylesheet loads the font stack, tokens, reset, and reusable components, while individual pages add their own page-specific layout rules on top.

The architecture is described in the header comment of `styles/styles.css`: every page links the shared stylesheet first, then optionally one page stylesheet. The import order is the design system, and the CSS is not bundled at build time.

## Shared architecture

- `styles.css` — root import list. This is the main shared stylesheet the site loads on most pages. It imports the fonts, tokens, reset, and reusable component styles. It is the canonical layer-order file.
  - Included directly by: `index.html`, `genealogy.html`, `about.html`, `lab.html`, `loader.html`, `realtime.html`, `references/index.html`, `report.html`, `workshops.html`, `visual-styleguide.html`

- `tokens.css` — design tokens for the palette, type scale, spacing, border, and shared CSS custom properties. This is the source of the site-wide theme values.
  - Loaded by: `styles.css`

- `base.css` — global reset and baseline HTML/body rules. This is the lowest shared layer and should not know about page layout or a specific component.
  - Loaded by: `styles.css`

- `logo.css` — the guide to the logo files in `images/logo/` and the size rule for a mark in a page.
  - Loaded by: `styles.css`

- `cameras.css` — drawing and state rules for the camera icon fleet, iris states, and visual treatment of camera SVGs. This file is responsible for the appearance of the camera graphics, not their placement on the page.
  - Loaded by: `styles.css`

- `chrome.css` — the shared site header/footer chrome, including the common navigation structure and framing for content pages.
  - Loaded by: `styles.css`

- `prose.css` — typography and inline-link treatment for long-form content blocks, used when a page opts in to the `gm-prose` pattern.
  - Loaded by: `styles.css`

- `vendor/newsreader.css`, `vendor/atkinson.css`, `vendor/jetbrains-mono.css` — self-hosted font faces, loaded through the root stylesheet.
  - Loaded by: `styles.css`

## Page-specific styles

These files are linked directly by HTML pages and provide page layout or unique presentation.

- `editorial.css` — shared typography, links and layout for the homepage and About.
  - Included by: `index.html`, `about.html`

- `index.css` — homepage-specific styling for the landing page.
  - Included by: `index.html`

- `camera-stage.css` — the six-camera field, its fact panels and its finale. Split out of `index.css` when the stage moved off the homepage; it is placement for one block and knows nothing about the page around it.
  - Included by: `visual-styleguide.html`

- `genealogy.css` — genealogy page layout: hero, the two generated charts and their marks, legend, row cards. Generated together with `genealogy.html` by `scripts-dev/build-genealogy.py`; edit the CSS string there.
  - Included by: `genealogy.html`

- `pages.css` — shared layout layer for content-style pages such as the editorial landing, report, transfer, references, workshops, and loader variants.
  - Included by: `lab.html`, `loader.html`, `references/index.html`, `report.html`, `workshops.html`

- `content-pages.css` — shared content-page styling for long-form editorial pages and generated reference pages.
  - Included by: `report.html`, `references/index.html`, `references/templates/references.template.html`, `workshops.html`

- `workshop.css` — Makeup Lab camera, recognition history, and face archive.
- `ghostyle-player.css` — Player camera, editor, and brush, with shared styling used by Transfer.
- `ghostyle-transfer.css` — Transfer photo inputs, preview, and sensitivity controls.

- `realtime.css` — layout, timeline, experiment phases, descriptor equalizer, and radial plot for the Makeup Inspector.
  - Included by: `realtime.html`

- `loader.css` — behavior and layout for the loader/fixture-analysis page.
  - Included by: `loader.html`

- `docs.css` — styling for generated functional documentation pages.
  - Used by: the functional documentation generated under `docs/`

- `references-list.css` — styling specific to the references list and generated reference pages.
  - Included by: `references/index.html`, `references/templates/references.template.html`

- `related.css` — shared cream second-level navigation joining complementary projects and cultural references.
  - Included by: `projects/index.html`, `references/index.html`, and both source templates

- `projects-list.css` — filter controls and responsive tabular layout for the generated complementary-projects page.
  - Included by: `projects/index.html`, `projects/templates/projects.template.html`

- `report-page.css` — report page-specific presentation.
  - Included by: `report.html`

- `research-false-positives.css`
  - Page layer of the false-positive method page: status box, figure panels, the text styles of the SVG figures, face grids with the "AI Gen" label, and data tables.
  - Included by: `research-false-positives.html`, after `styles.css`, `pages.css` and `content-pages.css`.

## Summary of the CSS load pattern

Most pages follow this basic pattern:

- `styles.css` is the universal layer and is always linked first.
- One page stylesheet is then added only when the page needs unique layout or a page-specific composition.
- For the long-form content pages, `pages.css` and `content-pages.css` are often used together.
- Makeup Lab uses `workshop.css`. Realtime uses `realtime.css` for the measurement workspace.

This makes the stylesheet folder a layered CSS system rather than a flat set of unrelated files: shared tokens and components first, page placement last, with the HTML deciding which page layer to attach.
