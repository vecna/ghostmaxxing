# tests/e2e

This folder contains Playwright end-to-end tests for browser-facing flows.

The tests exercise complementary-project generation and category filtering, cultural-reference page rendering and archive navigation, the generated genealogy chart (one mark per reference and per project, every mark resolving to an entry on its destination page), the homepage story carousel (ten cards, opening on the second, readable without JavaScript, and never scrolling the page sideways) together with the compact About page and the interactive camera field in the visual styleguide, loader behavior, overlay mode behavior, and face-matching workflows against the static app served locally.

These files are excluded from code2prompt because they are browser test implementation detail, but the project keeps them as regression coverage for user-visible flows.

The Workshop UI tests load known archive records and model responses to exercise
the verdicts, identity changes, overlays, About, and the clip consent flow.
The face-matching integration test also runs the actual face-api models on
`workshop-sequence.webm` to save two faces and observe a blank frame. Realtime's
camera baseline test opens the Makeup Lab to verify the shared ID and preview.

`ghostyle-player.spec.js` exercises the Ghostyle Editor with mocked models: the JSON text, the colour buttons, the brush, the eraser, the numbers of the 3D points, the zoom and the held picture, the upload of a Ghostyle and of a clip, the part of the picture and the result that a clip has, and the reading with the makeup guide. `helpers/reading-models.js` has the models with controlled distances that this test and `ghostmaxxing.spec.js` use.

`ghostyle-transfer.spec.js` exercises Ghostyle Transfer with the bundled models: local photo loading, the four views, the colour buttons, the JSON export, the upload for a review, the makeup of a synthetic face, the face position of the clean photo when the painted photo has no detection, and the shared saved faces.

`docs-guides.spec.js` builds the functional documentation and checks the two tool groups, the picture beside each tool, guide links and mobile path to Ghostyle Showroom.

`extension-popup.spec.js` loads the research browser extension in a real browser as an unpacked package: MediaPipe under the Manifest V3 content security policy, the capture of a tab, the selection of pictures, the request to a stand-in server and the delete request. The test copy has `<all_urls>` because a test cannot press the toolbar button that grants `activeTab`.
`ghostyle-projector.spec.js` exercises the Ghostyle Projector prototype with the fake camera: the calibration of the simulated projector, the mesh points on the camera image, the Space key, the projector window, and a calibration that finds no dot.

`join-research.spec.js` exercises Join the research with the fake camera and a stand-in for `/api/face-sets`: one picture, the consent, the package, the receipt file, the withdrawal, a refusal, a different version of the consent text, the private link, and the links from the menu and the homepage.

`fediverse.spec.js` exercises the Follow project updates page with a stand-in for `GET /api/fediverse`: the recent posts, the question for the server, the Follow links to that server, the copy of an address, and the page without the backend and without JavaScript.

The tests check what a tool does, not the words of a page. `helpers/ui-text.js` gives the English text of a message of `lab-js/i18n.js` from its key: a person can change the words there, and the tests still pass.

`saved-faces.spec.js` follows one face from Ghostyle Showroom to the Ghostyle Editor and the Makeup Inspector, and tests Saved Faces: the choice of a face while a tool is open, the double click and the double tap that delete, the name, the download, and the time limit of the faces, the start images and the captures. It also tests the "+" of the tools, the question to a different person, and the question when the face in use changes during a makeup step.

`tool-bar.spec.js` checks that the seven tools have the same bar, with the saved faces at the right and no link to a different tool.
