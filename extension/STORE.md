# Texts for the stores

Audience: the person who uploads the package.

One zip goes to the two stores: `npm run extension:zip`. Check the rules of each store on the day of the upload, because they change.

## Listing

| Field | Text |
|---|---|
| Name | Ghostmaxxing research |
| Summary (132 characters at most) | Select pictures of one actor in a film and send them to the Ghostmaxxing research on false positives in face recognition. |
| Category | Developer tools (Chrome), Other (Firefox) |
| Homepage | https://ghostmaxxing.vecna.eu/research-false-positives.html |
| Visibility | Unlisted |

Description:

> Ghostmaxxing research helps a study on false positives in face recognition. The study needs pictures of many persons, with several head positions for each person.
>
> Open a film in a tab and open the popup. The popup finds the faces in the visible tab. Select up to 8 pictures of one actor, write the name of the actor and the title of the film, and select Send.
>
> The pictures go to ghostmaxxing.vecna.eu. The server keeps them private. A reviewer accepts or rejects each set. The study publishes numbers only.
>
> The extension captures the visible tab only while its popup is open. It sends nothing before you select Send. A video with DRM gives no picture.

## Chrome Web Store

| Question | Answer |
|---|---|
| Single purpose | Collect pictures of one actor from a film in the active tab and send them to the Ghostmaxxing research server. |
| `activeTab` | The popup captures the visible tab to find faces in the film that the person watches. The capture starts when the person opens the popup and stops when the popup closes. |
| Host permission `https://ghostmaxxing.vecna.eu/*` | The popup sends the selected pictures to this server, deletes a sent set on request, and downloads the face model file from it. |
| Remote code | No. All the JavaScript and the WebAssembly module are in the package. The popup downloads one data file, the MediaPipe face model (`face_landmarker.task`). It has no code. |
| Data use | Website content: the pictures that the person selects, and the two labels that the person writes. Not sold, not used for a purpose other than the research. |

## addons.mozilla.org

The manifest declares `data_collection_permissions.required: ["websiteContent"]`. Firefox shows it at the installation.

Source code: the code of the extension is not minified and has no build step, thus no source package is necessary. The third-party library needs the links below.

Notes for the reviewer:

> This extension has no build step. Its own files are readable JavaScript: popup.js, config.js, lib/frames.js, lib/detector.js.
>
> Third-party library: MediaPipe Tasks Vision 0.10.35, without a change.
> Release: https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz
> Source: https://github.com/google-ai-edge/mediapipe/tree/v0.10.35
> - vendor/mediapipe/vision_bundle.mjs = package/vision_bundle.mjs, SHA-256 55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe
> - vendor/mediapipe/wasm/vision_wasm_internal.js = package/wasm/vision_wasm_internal.js, SHA-256 e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c
> - vendor/mediapipe/wasm/vision_wasm_internal.wasm = package/wasm/vision_wasm_internal.wasm, SHA-256 6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc
>
> The popup downloads one data file, the MediaPipe Face Landmarker model, from https://ghostmaxxing.vecna.eu/lab-js/vendor/face_landmarker.task (SHA-256 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff). It is a copy of https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task.
>
> `web-ext lint` gives one warning, UNSAFE_VAR_ASSIGNMENT, in vendor/mediapipe/vision_bundle.mjs. It is in the release file of the library.
>
> To test: open a page with a video that shows a face, open the popup, select a face, write the two labels, select Send. The request goes to https://ghostmaxxing.vecna.eu/api/face-sets.

## Privacy text

The stores ask for a privacy text. This one describes what the code does.

> Ghostmaxxing research captures the visible tab only while its popup is open, to find faces in a film. A capture stays in the memory of the popup and is not stored.
>
> The extension sends data only when you select Send. It sends to ghostmaxxing.vecna.eu: the pictures that you selected (square JPEG pictures of one face), the head angles of each picture, the name of the actor and the title of the film that you wrote, and the version of the extension. It does not send the address of the page, your browsing history, or a cookie. The server receives your IP address, as for each web request.
>
> The extension stores in the browser: the pictures that you selected and did not send, the title of the film, and the receipt of the last set that you sent. The receipt has a delete token. "Delete the last set" removes that set from the server.
>
> The server uses the pictures for the research on false positives in face recognition and for no other purpose. It keeps them private and deletes a set that is not accepted in 30 days. The research publishes numbers only. Contact: the address on https://ghostmaxxing.vecna.eu/data-protection.html.
