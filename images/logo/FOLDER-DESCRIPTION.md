# images/logo

This folder contains the Ghostmaxxing logo: the mark, the small cut, the logotypes and the icons. The mark is a ghost with a band of makeup across one eye.

`scripts-dev/build-logo.cjs` writes every image in this folder from one geometry. Do not edit the files: change the script and run `npm run update:logo`. `npm run validate:logo` compares the SVG files with the script.

- `mark-color.svg` and `mark-onlight.svg` are the same file: the mark in colour for orange, cream and white. `mark-ondark.svg` is for dark green and the dark tools. `mark-mono-ink.svg` and `mark-mono-cream.svg` have one colour.
- `mark-small-*.svg` are the small cut, for sizes below 24 px, in the same four variants. `mark-favicon.svg` is the tab icon of all pages.
- `lockup-horizontal-*` and `lockup-stacked-*` are the mark with the word "Ghostmaxxing", as SVG and as PNG with a transparent background, in the four variants. They are for use outside the site. The clear space is inside each file. The word is Newsreader Bold as outlines.
- `favicon-16.png`, `favicon-32.png` and `favicon-48.png` are the small cut on a transparent background. `favicon-180.png` is the Apple touch icon. `favicon-512.png` and `icon-maskable-512.png` are the icons of `web-files/manifest.webmanifest`. The last three have an orange background.

`styles/logo.css` has the rules for use: which file for which surface, minimum size and clear space. `visual-styleguide.html` shows them.

The image files are excluded from code2prompt because they are visual brand assets. This description is included so prompt output keeps the list of files and the rules.
