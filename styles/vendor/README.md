Vendor asset inventory for locally mirrored web fonts.

`styles/pages.css` imports `newsreader.css` and `atkinson.css`, which provide the self-hosted display and UI font faces used across the site so development and local demos do not fetch font assets from a third-party network.

## Local font files

| Local file | Font family | Notes |
|---|---|---|
| `newsreader.css` | `Newsreader` | Display serif for headlines and the wordmark. |
| `atkinson.css` | `Atkinson Hyperlegible` | Sans-serif body, nav, and small-print text. |

## Font files downloaded

The self-hosted setup uses `.woff2` files in this directory with the names expected by the CSS.

| Font family | Local files |
|---|---|
| `Newsreader` | `newsreader-latin.woff2`, `newsreader-latin-ext.woff2`, `newsreader-italic-latin.woff2`, `newsreader-italic-latin-ext.woff2` |
| `Atkinson Hyperlegible` | `atkinson-latin.woff2`, `atkinson-latin-ext.woff2`, `atkinson-bold-latin.woff2`, `atkinson-bold-latin-ext.woff2`, `atkinson-italic-latin.woff2`, `atkinson-italic-latin-ext.woff2` |

## To do: files for the weight 550

The CSS uses three weights: 400, 550 and 700. No file here has the weight 550. The browser shows 700 for `Newsreader` and `Atkinson Hyperlegible`, and 600 for `JetBrains Mono`. The middle weight becomes visible when these files are added. No CSS rule of a page changes.

| Font family | File to download | Then |
|---|---|---|
| `Atkinson Hyperlegible` | The variable file of Atkinson Hyperlegible Next (weights 200 to 800), from Google Fonts or from `github.com/googlefonts/atkinson-hyperlegible-next`. The first Atkinson Hyperlegible has only 400 and 700. | Atkinson Hyperlegible Next is a new drawing of the family: the letters and their widths change a little. Check the pages, and adjust the `Atkinson Fallback` face in `atkinson.css`. |
| `Newsreader` | The variable file of Newsreader, from Google Fonts. Check that its weight axis includes 550. | Replace the 400 and 700 faces in `newsreader.css` with one face that has `font-weight: 400 700` or the full range of the file. |
| `JetBrains Mono` | The variable file of JetBrains Mono, from Google Fonts or from `github.com/JetBrains/JetBrainsMono`. Check that its weight axis includes 550. | Replace the 400 and 600 faces in `jetbrains-mono.css`. |

Use the `.woff2` files, with the `latin` and `latin-ext` subsets as the files above. Keep the licence text of each family in `LICENSE-fonts.txt`.

## Update rule

When the font families or file names change, update the corresponding CSS file and verify the app no longer requests `fonts.googleapis.com` or `fonts.gstatic.com` during local use.
