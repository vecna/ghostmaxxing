# pages-js

This folder contains the small page-level JavaScript files for Ghostmaxxing's static informational and content pages. Unlike the main lab runtime in `lab-js/`, these scripts are not the app engine; they handle specific UI behaviors for landing pages and support pages such as the homepage, genealogy page, and shared site navigation.

The scripts here are loaded directly by the HTML pages without a bundling step, and they keep page logic small, self-contained, and dependency-light.

## Files

- `camera-stage.js` — the camera-field interaction, formerly `index.js` and formerly on the homepage. It now runs in the assets section of `visual-styleguide.html`. It builds the animated field of camera icons, loads fact copy from `/data/camera-facts.json`, reveals camera facts as each type is cleared, updates the progress state, and triggers the finale when all camera types are found. Its stylesheet is `styles/camera-stage.css` and it clones the camera `<template>` elements that live in the same page.

- `story.js` — homepage story carousel. Hand-picked cards on the browser's own horizontal scroller: it builds the dots and arrows, makes the neighbouring previews clickable, opens on the second card rather than the first, and keeps the current card in step with the scroll position. It adds no motion of its own and the carousel never advances by itself. Without it the track is still an ordinary horizontal scroller carrying every card, so the story stays readable.

- `checks.js` — the face check section of the homepage. It reads the two groups of radio buttons (detection, matching), writes the state on the mark of `styles/face-check.css` with its `aria-label`, writes the sentence below the mark, and turns off the matching group when the two detections find no face. It has no number and no measurement. Without it the first state stays on the page.

- `fediverse.js` — the accounts of `fediverse.html`. It gets the recent posts from `GET /api/fediverse` of the backend, copies an address, and makes the Follow buttons. A person follows from their own server, so the page asks one time for its name, keeps it in `localStorage` (`gm-fediverse-server`), and links each button to `/authorize_interaction` on that server. It sends no request to that server. Without it the addresses, the feeds and the instructions stay on the page.

- `nav.js` — shared site navigation menu behavior for the "Know more" dropdown. It toggles the menu, handles outside clicks and Escape key dismissal, and closes the menu when focus leaves the nav.

- `stamp.js` — genealogy stamp layout script. It bends caption text around a circular stamp or emblem by computing arc geometry, keeping the letters aligned with the icon, and re-laying out on resize or when web fonts finish loading.

## Purpose

This folder is intentionally compact: it holds only page-specific interactions that are not part of the face-analysis or lab tooling. The code here favors direct DOM work and lightweight behaviors over broad shared state or application architecture.
