# docs-src

This folder is the editable source for Ghostmaxxing's functional documentation. It is maintainer-authored, translatable documentation rather than generated HTML.

`en/pages.json` defines source fragments, output paths, titles, descriptions, and navigation sections. The referenced HTML body fragments provide the page contents. `README.md` documents the translation and screenshot contracts.

`en/index.body.html` groups the tools and the guides. Each tool has a step picture from `images/home/`. `en/ghostyle-showroom.body.html` covers the first camera test and the start images, the meter, the paint share and the directions, the ranking, Make it yours, publishing, and Makeup mode. `en/digest-experiments.body.html` has the Fediverse accounts that repeat or select posts: its rules must agree with `lib/digest.js` of the backend.

Run `npm run docs:functional` to generate public pages under `docs/`; edit this directory for lasting content changes, not the generated HTML. Screenshots referenced by the documentation are published under `docs/assets/screenshots/` and are captured separately with `npm run docs:screenshots`.
