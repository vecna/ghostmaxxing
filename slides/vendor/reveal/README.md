# reveal.js 6.0.2

A copy of the files of [reveal.js](https://revealjs.com) that the slide decks in `slides/` use. The pages load these files from this folder, so a deck makes no request to a third party.

- Source: the npm package `reveal.js`, version 6.0.2 (`npm pack reveal.js@6.0.2`).
- Licence: MIT. The text is in `LICENSE`.
- The files are not changed.

| File here | File in the package | SHA-256 |
|---|---|---|
| `reveal.js` | `dist/reveal.js` | `aa1bbbf2617b23a623b23612cb3c5bdb63de512e652bf20fcfa832b045d37844` |
| `reveal.css` | `dist/reveal.css` | `615ee850cbbb98a0f688b60ed37b21819a3f54c9f3e6f20e33e63693ab74a0c0` |
| `reset.css` | `dist/reset.css` | `39413c3490fdcf826427c26ff4c1ee59ea961a0aa8507c18454e0c6dc96c12d8` |
| `markdown.js` | `dist/plugin/markdown.js` | `7a8991997115b882b5f7813a903ed74bf17ab0bbdb90569d5f4331680af92ad9` |
| `notes.js` | `dist/plugin/notes.js` | `447c42f365876e41853de81453d0c53c580c5b2099132e8f61200de4a0ba2af3` |

`markdown.js` has a copy of the Markdown parser marked. `notes.js` opens the notes of the speaker in a second window.

To use a newer version: run `npm pack reveal.js@<version>` in a temporary folder, copy the five files and `LICENSE`, write the new version and the new SHA-256 values here, then run `npm run slides` and look at each deck.
