# Ghostmaxxing API reference

This site is the generated reference for developers: the modules, functions, parameters and events of the tools. The menu on the left lists the modules.

To use a tool, read the [guides](/docs/). To change the code, start with [Develop](/docs/develop/).

## Where to find what

| Question | Page |
|---|---|
| How do I use a tool? | [Guides](/docs/) |
| What is a distance, a match threshold or a descriptor? | [Understand the results](/docs/understand/) and the [glossary](/docs/glossary/) |
| How do I write a Ghostyle? | [Write a Ghostyle](/docs/develop/ghostyle-authoring.html), then [`ghostyles/00-template.js`](module-ghostyles_00-template.html) |
| Which module or function do I need? | The menu of this site, and the module table in [Develop](/docs/develop/#lab-runtime) |
| What does a script do and which files does it change? | [Maintain](/docs/maintain/) |

## Tools and their entry modules

| Tool | Page | Entry module |
|---|---|---|
| Makeup Lab | `lab.html` | `lab-js/workshop/main.js` |
| Makeup Inspector | `realtime.html` | `lab-js/realtime/realtime.js` |
| Video Analyser | `loader.html` | `lab-js/loader.js` |
| Ghostyle Player | `ghostyle-player.html` | `lab-js/ghostyle-player/main.js` |
| Ghostyle Transfer | `ghostyle-transfer.html` | `lab-js/ghostyle-transfer/main.js` |
| Ghostyle Fuzzer | `http://localhost:11111` | `scripts-dev/localfuzzer/server.cjs`, `scripts-dev/ghostyle-fuzz.cjs` |

## Ghostyle interface

A Ghostyle is an ES module with an entry in `ghostyles.json`. The tools find what it can do from its exports:

- `onDraw(ctx, landmarks, box)` draws in 2D on the camera image;
- `paintUV(ctx, params, helpers)` paints a texture for the MediaPipe mesh;
- `onInit()` and `onClear(ctx)` are optional;
- `params` gives optional controls to the user.

The Ghostyle Player gives the drawing helpers in `window.gstmxx`. Their types are in [Ghostmaxxing.d.ts](https://github.com/vecna/ghostmaxxing/blob/main/lab-js/Ghostmaxxing.d.ts).

`npm run validate:ghostyle` checks the header block, `@name`, `@description` and the exports. It does not check the other required tags.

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
3. Check `Ghostmaxxing.d.ts`, the code that listens to the events, and the tests.
4. Change the code comments and the guide in the same commit.
5. Run the tests for that module, then the browser tests for that tool.
