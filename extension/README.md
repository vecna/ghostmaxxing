# Ghostmaxxing research (browser extension)

Audience: the maintainer and people who help the research on false positives.

**This extension is an experiment. The site does not link to it.**

It collects pictures of one actor from a film that plays in the browser, and sends them to the Ghostmaxxing server. The research on false positives needs many persons with several head positions each: [research-false-positives.html](https://ghostmaxxing.vecna.eu/research-false-positives.html). The extension uses the same route as the Ghostyle Fuzzer, `POST /api/face-sets`.

It works in Firefox and in Chrome. Its code is plain JavaScript, with no build step. The one third-party library is MediaPipe Tasks Vision: see `THIRD-PARTY.md`.

## How to use

1. Open a film in a tab and make the video large.
2. Select the extension button. The popup opens and the film continues.
3. The popup shows the faces that it finds. Select a face to keep it. Keep the faces of one actor only.
4. Select a kept picture to remove it. A set has 8 pictures at most.
5. Write the name of the actor and the title of the film, then select **Send**.

After **Send**, the popup is empty and ready for the next actor. It keeps the title of the film. **Delete the last set** removes the last set from the server.

## What the extension does and does not do

- It captures the visible tab about one time per second, only while the popup is open. The capture is used to find faces and is not stored.
- It finds faces with MediaPipe in the popup. It does not know who a face is: the person selects the pictures of one actor. A face-recognition model is not used for the selection, because it would remove the pictures where the model fails, and the research measures those cases.
- It offers a face one time for each head position. A second picture with the same yaw and pitch adds nothing to a set.
- It sends nothing before **Send**. Then it sends the selected pictures (square JPEG, 512 px at most), the head angles of each picture, the name of the actor, the title of the film and the version of the extension. It does not send the address of the page.
- The server checks each picture again and keeps a set private until a reviewer accepts it. `gstmxx-backend/tutorials/face-sets.md` has the rules.

## Limits

- A video with DRM is black in a capture. The popup finds no face.
- A face smaller than 72 px in the capture is refused. Make the video larger, or use a larger window.
- The popup closes when you select the page. The kept pictures stay, and the capture stops until you open the popup again.
- Two face sets with the same actor are one person for the research. The name of the actor is there to find them. The server does not join them.
- Tested in Chrome only (`tests/e2e/extension-popup.spec.js`). For Firefox, the package passes `web-ext lint` of Mozilla with one warning, in the MediaPipe file, but no test runs in Firefox. Firefox 140 or later is necessary.

## Develop

```sh
npm run extension:vendor     # copy the MediaPipe release files into extension/vendor/
```

Then load the folder `extension/`:

- Chrome: `chrome://extensions`, **Developer mode**, **Load unpacked**.
- Firefox: `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on**, select `manifest.json`.

`extension/vendor/` is not in the repository. The files come from `lab-js/vendor/` and `scripts-dev/extension-build.cjs` refuses a file that is not the official release file.

To use a local server, make a development package. It replaces the origin in `config.js` and in `manifest.json`:

```sh
npm run extension:zip -- --origin http://localhost:4040
```

Tests:

```sh
npx vitest run tests/unit/extension-frames.test.js tests/unit/extension-build.test.js
npx playwright test tests/e2e/extension-popup.spec.js
```

## Release

1. The extension has the version of the package. `npm version patch` in the repository root changes `manifest.json` too. Do not change it by hand.
2. `npm run extension:zip` writes `build/extension/ghostmaxxing-research-<version>.zip`. The zip is the same for Firefox and Chrome, and the same each time for the same files.
3. Upload the zip. `STORE.md` has the texts for the two stores and the notes for the reviewers.

## Files

| File | Content |
|---|---|
| `manifest.json` | Manifest V3. Permissions: `activeTab` and the Ghostmaxxing origin. No background script, no content script. |
| `popup.html`, `popup.css`, `popup.js` | The popup: capture, the faces that wait, the kept pictures, the two labels, **Send**. Fixed size, no scroll. |
| `config.js` | The origin of the server and the capture interval. |
| `lib/frames.js` | Pure rules: head angles, the cut of a picture, which faces are new, the manifest. The same numbers as the Ghostyle Fuzzer. |
| `lib/detector.js` | Loads MediaPipe and the face model. |
| `icons/` | The Ghostmaxxing mark, from `images/logo/`. |
| `THIRD-PARTY.md`, `third-party.json`, `licenses/` | The third-party library, its release files, their SHA-256 and the licence. |
| `STORE.md` | Texts for the Chrome Web Store and for addons.mozilla.org. |
