# Ghostmaxxing API reference

This site is the generated reference for developers: the modules, functions, parameters and events of the tools. The menu on the left lists the modules.

To use a tool, read the [guides](/docs/). To change the code, start with [Develop](/docs/develop/).

## Where to find what

| Question | Page |
|---|---|
| How do I use a tool? | [Guides](/docs/) |
| What is a distance, a match threshold or a descriptor? | [Understand the results](/docs/understand/) and the [glossary](/docs/glossary/) |
| How do I write a Ghostyle? | [Write a Ghostyle](/docs/develop/ghostyle-authoring.html), then [`ghostyle-format`](module-ghostyle-format.html) |
| Which module or function do I need? | The menu of this site, and the module table in [Develop](/docs/develop/#lab-runtime) |
| What does a script do and which files does it change? | [Maintain](/docs/maintain/) |

## Tools and their entry modules

| Tool | Page | Entry module |
|---|---|---|
| Makeup Lab | `lab.html` | `lab-js/workshop/main.js` |
| Makeup Inspector | `realtime.html` | `lab-js/realtime/realtime.js` |
| Video Analyser | `loader.html` | `lab-js/loader.js` |
| Ghostyle Editor | `ghostyle-player.html` | `lab-js/ghostyle-player/main.js` |
| Ghostyle Transfer | `ghostyle-transfer.html` | `lab-js/ghostyle-transfer/main.js` |
| Ghostyle Projector (prototype) | `ghostyle-projector.html` | `lab-js/ghostyle-projector/main.js` |
| Ghostyle Fuzzer | `http://localhost:11111` | `scripts-dev/localfuzzer/server.cjs`, `scripts-dev/ghostyle-fuzz.cjs` |

## Ghostyle interface

A Ghostyle is a JSON file with an entry in `ghostyles.json`. It lists shapes on the points of the MediaPipe face mesh. The tools run no code from a Ghostyle.

- [`ghostyle-format`](module-ghostyle-format.html) checks a file, resolves the points and paints the shapes on the UV texture;
- [`ghostyle-id`](module-ghostyle-id.html) makes the id of a new Ghostyle, from two words and a number;
- [`ghostyle3d-uv-renderer`](module-ghostyle3d-uv-renderer.html) puts the texture on the face in each frame and keeps the eyes and the mouth clear;
- [`face-paint-mesh`](module-face-paint-mesh.html) gives the eye and mouth openings.

`npm run validate:ghostyles` checks each file in `ghostyles/` and the list in `ghostyles.json`.

## Build this site

```sh
npm run docs             # build this reference into docs/jsdoc/
npm run docs:rebuild     # delete docs/jsdoc/ only, then build it again
npm run docs:functional  # build the guides into docs/
```

The sources are the JSDoc comments in the code, this file (`JSDOC_index.md`) and the files in `tutorials/`.

## Before you change an interface

1. Read the guide of the tool, to know what the user expects.
2. Read the module and its page in this reference.
3. Check the code that listens to the events, and the tests.
4. Change the code comments and the guide in the same commit.
5. Run the tests for that module, then the browser tests for that tool.
