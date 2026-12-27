# Ghostmaxxing brand voice

Audience: contributors, editors, translators and coding agents.

Read this file before you write or change public text. The [visual styleguide](/visual-styleguide.html) has the rules for colours, typography and components. `tutorials/seo.md` has the rules for metadata, previews and the sitemap.

## Readers and purpose

An activist should be able to try a pattern before learning the technical terms. A reader who supports surveillance should be able to check our claims against sources and repeat our tests. Keep our political position and satire. Separate what we measured, what others documented, what we believe and what we still need to test.

Lead with Ghostmaxxing. Name NINA in About and at links to its services. Give Confidential Disclosure a visible place on the homepage. Invite people who know how surveillance is used, even if they cannot prove abuse.

## 1. Who does what

**Ghostmaxxing** is independent free software to test face-recognition camouflage. Start with Ghostyle Showroom. The site also has tools for workshops and research, an archive of references, and an optional public gallery on the Fediverse.

The project comes from political hacking. It is against the normalisation of biometric surveillance. Say that position with experiments, documented deployments and methods that a reader can inspect.

**Ghòstati!** is the initiative of **NINA's Universal Union** (in Italian: Sindacato Universale di NINA). Keep the name Ghòstati! in all languages. The Universal Union organises the workshops and operates **Confidential Disclosure**. Ghostmaxxing supplies the software.

Give the full attribution in About. Vecna maintains Ghostmaxxing.

> Ghostmaxxing develops the software. Ghòstati!, part of NINA's Universal Union, organises workshops and handles Confidential Disclosure.

A public gallery submission is not a confidential disclosure. Name the organisation that receives each thing.

Link to these pages. Do not copy questionnaires, Onion Service addresses or security instructions from them:

| Purpose | English | Italian |
|---|---|---|
| Initiative | https://sindacato.nina.watch/en/initiatives/ghostati/ | https://sindacato.nina.watch/it/iniziative/ghostati/ |
| Workshop guide | https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/ | https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/ |
| Confidential Disclosure safety check-up | https://sindacato.nina.watch/en/ghostati/report/ | https://sindacato.nina.watch/it/ghostati/segnalazioni/ |
| Confidential Disclosure submission | https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4 | https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4 |
| Universal Union blog | https://sindacato.nina.watch/en/blog/ | https://sindacato.nina.watch/it/blog/ |

The Universal Union blog has other initiatives too. Do not call it the Ghostmaxxing blog.

## 2. Names

Use these names in menus, headings, guides, metadata and translations. Do not translate them. Do not use the older names.

| Name | Page | Why this name | Older names, do not use |
|---|---|---|---|
| **Makeup Lab** | `lab.html` | The place to test real makeup against a saved face, alone or in a workshop. | Workshop Lab, Camouflage lab, Browser Lab, Face Camouflage Lab |
| **Makeup Inspector** | `realtime.html` | It inspects each makeup step: a technical measurement during the application of makeup. | Makeup Explorer, Realtime, Latent Space Visualizer |
| **Video Analyser** | `loader.html` | It analyses a makeup session that is already on video. | Video Loader, Loader, Makeup video analyser |
| **Ghostyle Showroom** | `ghostyle-showroom.html` | Try patterns and customize them for your face. | |
| **Ghostyle Editor** | `ghostyle-player.html` | Draw and edit a Ghostyle. | Ghostyle Player, Face Brush |
| **Ghostyle Transfer** | `ghostyle-transfer.html` | It transfers makeup from two photos into a Ghostyle. | |
| **Ghostyle Projector** | `ghostyle-projector.html` | It projects a guide for makeup on a face. A prototype: it is not in the menus or in the documentation directory. | |
| **Saved Faces** | `saved-faces.html` | It shows the faces that the tools saved in this browser. It opens from the bar of each tool and is not in the menus. | |
| **Join the research** | `join-research.html` | A person gives pictures of the face to the research on collisions, with the camera, and gets a receipt to delete them. | |
| **Research on collisions** | `research-false-positives.html` | The method and the results of the research. | False positives (in the menus) |
| **Ghostyle Fuzzer** | Docker, guide at `/docs/guides/localfuzzer.html` | It makes and tests many random Ghostyles, which is fuzzing. | Local Fuzzer |

Rules for the names:

- Feature Ghostyle Showroom, Makeup Lab and Ghostyle Fuzzer. Group the other four tools under Secondary tools.
- **Saved Faces** with two capitals is the page. A **saved face** is the data. The **face in use** is the saved face that a tool compares with. Do not write "in memory" for a saved face: in this project that is data that the page forgets when it closes.
- After the first mention on a page, "the lab", "the inspector", "the editor" and "the fuzzer" are permitted.
- **Research on collisions** is in the first group of the Tools menu, with the featured tools. Below it, the button **Join the research** opens `join-research.html`. On the homepage, the button is **Join the research on face collisions**.
- **Collision**: a face-recognition model matches the faces of two different persons. Use it in menus, headings and invitations, and give the definition at the first mention on a page. The technical term is **false positive**: use it in the method, the consent text and the documentation.
- The button in the header is **Try a Ghostyle** and opens Ghostyle Showroom.
- The search button in Ghostyle Showroom is **Customize Ghostyle**.
- The line below the site name is "Makeup that confuses face recognition".
- Do not rename files, routes, functions or model names to agree with a display name.
- **Ghostyle**: a digital makeup pattern you can try on your face. Explain the camera overlay in guides and the JavaScript file in technical documentation. Write "Ghostyle" and "Ghostyles". Give the definition at the first mention on a public page. Do not call it a filter or an effect.
- **Match threshold** is the technical term, and its value is 0.60 in all the tools. A distance at or below 0.60 is a match. A distance above 0.60 is a non-match. Link it to `/docs/glossary/#match-threshold`. The homepage calls it the **match line**. Do not use other words for it.

## 3. How to write

Write new text in simple technical English. There are two exceptions: a hard judgement of the surveillance industry can have some emotion, and the terms of face recognition stay as they are.

1. Start with the action or the result. Say what the reader can test, inspect or repeat.
2. Use short sentences with one subject and one verb in the active voice. One instruction for each sentence.
3. Use one word for one thing. Do not change a term for variety.
4. Give the simplest information first and the details after it.
5. Say each thing one time. Repeat a text only in three cases: it is valid in two different contexts, it is a link that is useful from two places, or it is a core idea that a landing page states and a detail page develops.
6. Avoid rhetoric, evocative phrases, slogans and metaphors. Do not ask rhetorical questions or build suspense. Use a heading that names the task or states the finding. Explain what changed and what the model did. Reserve questions for real reader questions, such as those in the FAQ.
7. Do not use promotion words: revolutionary, groundbreaking, unlock, seamless, empower, leverage.
8. Do not use em dashes in new text. Use a full stop, a comma, a colon or parentheses.
9. Name the action and the receiver in a link: "Open the Makeup Lab", "Read NINA's safety check-up". Do not write "Discover the possibilities" or "Leak to us".
10. Do not invent evidence: no invented results, partners, numbers, quotes or features. A claim without a measurement links to `tutorials/research-to-be-done.md`, where the experiment is described.
11. Keep the argument against biometric surveillance. Do not make it neutral and do not add marketing.
12. Use a table only to compare a list of entries on the same properties. Use a sentence or a list for the rest. Use a coloured box only for a different topic or for optional information.
13. Put one sentence in bold on each page: the information that the reader must not miss. Bold is also for the labels of buttons in a guide. Do not use bold for other emphasis.
14. Use sentence case for headings. A heading in a guide is an instruction or a noun phrase, without a full stop. No emoji.
15. Describe the software, the model or the study as the subject. Avoid "I", "we" and "our research" in project copy. Use "you" for instructions.
16. In a translation, the organisation, the destination and the consent must mean the same thing. Do not translate Ghòstati! into Ghostmaxxing.

Examples:

| Do not write | Write |
|---|---|
| Unlock the transformative power of adversarial beauty. | Save a clean face in the Makeup Lab. Then compare the reading after you apply makeup. |
| Your face is now invisible. | The detector found no face in this frame. |
| Green means you are safe to go. | The distance is above the match threshold in this test. |
| A seamless ecosystem of resistance. | Record the test conditions, thus another person can repeat the test. |
| Our anonymous reporting backend. | NINA's Universal Union operates Confidential Disclosure. |

## 4. The limits statement

The statement that a result is not a guarantee is in **one place**: [Why a result is not a guarantee](/docs/understand/#limits). It gives the three reasons (we do not know the technology of the adversary, each face is different, other signals can identify a person) and says why we do it anyway.

- The homepage has one sentence about it, on the carousel card that shows 0.61, with a link to that section.
- Other pages link to that section when they need it. They do not write the statement again.
- Do not add "this is not protection" to headings, leads, tiles, metadata or footers.
- This rule does not permit a false promise. Do not write: invisible, anonymous, untrackable, undetectable, safe in public, protects you from surveillance, fools every camera.

## 5. Technical accuracy

- Report both outcomes. If detection fails, there is no distance. A detected face matches at 0.60 or below. Above 0.60 through 0.65, label the non-match as near the line. A comparison with one face cannot establish a false identification.
- **Detection** finds a face. **Landmarks** estimate its geometry. **Matching** compares two descriptors. These are different steps: use the correct word.
- A face-api **descriptor** is for face matching. MediaPipe FaceLandmarker gives geometry only. MediaPipe ImageEmbedder gives a general image similarity, not a face descriptor.
- "No face found", "model loading", "camera denied" and "model error" are different states.
- A Ghostyle on the camera image does not show that real makeup will give the same result.
- For a result, give the tool, the model, the threshold and the conditions: pose, light, camera, distance.
- A planned feature has the label "planned". Do not show it as an available action.
- "Local" describes where the face comparison runs. An optional upload sends a clip to the server: [data-protection.html](/data-protection.html) has the facts. Do not write "nothing leaves your device".
- The Fediverse publishes approved public clips. A confidential disclosure does not go to the gallery or to the Fediverse.

Words that need a specific model or result next to them: evasion, attack, spoofing, defeated, camouflage, anonymisation.

## 6. Text for other sites

Short:

> Ghostmaxxing is free software to test face-recognition camouflage in the browser.

Medium:

> Ghostmaxxing is free software to test face-recognition camouflage in the browser. Try a digital makeup pattern in Ghostyle Showroom. Test real makeup with Makeup Lab and Makeup Inspector. The project also keeps an archive of references.

Workshop:

> Ghòstati!, part of NINA's Universal Union, runs workshops with the Ghostmaxxing tools. Participants paint their faces and test the result together.

Rules:

- Link the name to `https://ghostmaxxing.vecna.eu/` and the source code to `https://github.com/vecna/ghostmaxxing`.
- Give research to its authors. Separate the result of a paper from a test that we repeated.
- An integration, an article or a review is not a partnership.
- Use the image of a participant only with permission for that publication. Do not show private receipts or faces from confidential disclosures.

## 7. Text by page

- **Homepage:** the heading is the principle: no one should be recognised automatically in public. The page title in the metadata stays "Tools to challenge face recognition" (see `seo.md`). Below the heading, say what a Ghostyle is, that the project collects, tests and plays with Ghostyles, and that a pattern that works on a face is a guide for real makeup. Keep "face recognition" in that text. Do not name one actor or one region there, and do not link it. Lead with the Showroom. Say that the patterns are shared, that each person can adapt a pattern to one face, and that the aim is the least invasive makeup that works for each person. Give the painted part of the face with a picture of a pattern, only if it was measured. The story opens on its second card, the first test of a pattern. A claim about public space links to its source on Problems of face recognition. The final card of the story has only links that the rest of the homepage does not have. The workshop row names NINA and shows a photograph only with permission. Explain once that a Ghostyle is a digital makeup pattern. Show how to test and adjust it for one face. Use an image, a visible link and at most 140 characters of description per tool. Keep installation requirements in the guides. Underline text links even before hover. Keep six questions above the footer, under the heading "FAQ", each with its own camera icon. The six icons are all in use: link to a dedicated FAQ if more questions are needed. In the answer about the models, the name of each model links to a page that describes it.
- **About:** the project: why it exists, its two aims, how the test works, who maintains it and how to contribute. The last section describes the Confidential Disclosure node: who operates it, its software and its questionnaires. It links to NINA for the policies and does not copy them. The two aims are the least invasive makeup for each face, and face makeup that is common. State the second as a long-term aim, not as a protection that exists now: the FAQ says that a visible pattern can attract attention today. No list of sources about face recognition.
- **Problems of face recognition** (`face-recognition-problems.html`): the documented uses of face recognition, each with its source. The homepage and About link to it.
- **Tool pages:** the next action and the state of the model. No political text during a task.
- **Guides:** "How to use" is the first section. Conditions such as light are a note after the steps.
- **Develop and Maintain:** commands, options, files that change. No persuasion.
- **References and genealogy:** the work, its source, what it showed, its limits, and if the tools can test it again.
- **Fediverse posts:** short, with the test conditions.
- **Links to workshops and reporting:** name NINA and let its pages give the details.

## 8. Checks before you publish

- Does each tool have its name from section 2?
- Is "Ghostyle" defined at its first mention?
- Is the match threshold 0.60, with a link to the glossary?
- Is there one bold priority sentence, and no other bold emphasis?
- Does the text say each thing one time?
- Is each organisation named for what it does?
- Is the limits statement a link, not a copy?
- When a tool, an upload flow or a menu changes: did you change the text, the metadata, the translations and this file in the same commit?
