# SEO and link-preview guide

This file defines the public identity, page metadata and validation rules for Ghostmaxxing. Metadata must describe the linked page plainly. It must not make claims that the page does not support.

## Public identity

- Canonical origin: `https://ghostmaxxing.vecna.eu/`
- Project name: Ghostmaxxing
- Historical application name: Ghòstati
- Author: Claudio Agosti
- Author nickname: vecna
- Author homepage: `https://me.vecna.eu/`
- Author profile: `https://github.com/vecna`
- Source repository: `https://github.com/vecna/ghostmaxxing`

Use one stable Person node for the author:

```json
{
  "@type": "Person",
  "@id": "https://me.vecna.eu/#vecna",
  "name": "Claudio Agosti",
  "alternateName": "vecna",
  "url": "https://me.vecna.eu/",
  "sameAs": ["https://github.com/vecna", "https://retro.pizza/@vecna"]
}
```

NINA is not the publisher or owner of the full project. NINA is the organization for which vecna developed the initial concept. NINA is currently responsible for the workshops and for the separate Confidential Disclosure platform. The workshop and Confidential Disclosure pages now live on sindacato.nina.watch. Reflect that limited responsibility there and in about.html; do not assign NINA as publisher of the lab, archives, documentation or other project pages.

## Titles and descriptions

The homepage title is `Ghostmaxxing — Tools to challenge face recognition`. Tool titles use `Tool — Ghostmaxxing`. Other pages omit the project suffix. Open Graph titles match the HTML title. Descriptions say what the visitor will find. Prefer a short noun phrase or direct sentence. Avoid slogans, rhetorical questions, promises, superlatives and claims of protection.

Open Graph and Twitter descriptions may be shorter than the search description. They should still describe the specific page, not Ghostmaxxing in general.

Examples:

- Projects: “Clothing, makeup, masks, light and other projects aimed at computer vision.”
- References: “Research, artworks and campaigns about face-recognition camouflage.”
- Genealogy: “A timeline linking face-reading systems to documented research, artworks and projects.”

## Preview images

Preview images are absolute, fetchable 1200×630 JPEG files. Open Graph and Twitter must use the same file, dimensions, MIME type and page-specific alt text.

| Page group | Image |
|---|---|
| Default pages and documentation | `images/social/ghostmaxxing-generic.jpg` |
| Projects catalogue | `images/social/ghostmaxxing-glasses.jpg` |
| Reference archive | `images/social/ghostmaxxing-canopy.jpg` |
| Genealogy | `images/social/ghostmaxxing-pole.jpg` |
| Community gallery | `images/social/ghostmaxxing-gallery.jpg` |

The source list and generation notes live in `images/social/cards-manifest.json` and `images/social/FOLDER-DESCRIPTION.md`. New preview assets belong in `images/social/` or `images/preview/`; never overwrite an unrelated source image in `images/`. Record the source and generation method in the social-card manifest when adding a page-specific card.

Use the correct document language. Link a translation with `hreflang` only if the translation exists.

## Structured data

Every indexed page has exactly one parseable Schema.org JSON-LD block.

- Homepage: `WebSite`, the author `Person`, and `SoftwareApplication`.
- Use tool-specific metadata and the tool names in `tutorials/brand-voice.md`. The Makeup Lab declares a `WebApplication`. Describe the Makeup Inspector as measurement of makeup steps, Ghostyle Showroom as the first place to try a pattern, Ghostyle Editor as a tool to draw and edit Ghostyles, Ghostyle Transfer as a tool to make a Ghostyle from two photos, and the Video Analyser as a tool for recorded video.
- About: `AboutPage`, the Ghostmaxxing `Project`, and vecna as author.
- Projects, references and genealogy: `CollectionPage` and generated `ItemList`, with vecna as author.
- Gallery: `CollectionPage` with an `ImageGallery`, vecna as author, and links to the gallery RSS feed and ActivityPub actor.
- Functional and API documentation: `TechArticle`, with vecna as author.
- Workshops: `CollectionPage`, with NINA as the responsible publisher or organizer.
- Report: `WebPage` and `ContactPoint`, with NINA identified as operator of the separate GlobaLeaks submission service. Do not imply that Ghostmaxxing receives or operates submissions.
- Other project pages: the closest accurate page type, with vecna as author.

Research references use `ScholarlyArticle`; artistic and activist records use `CreativeWork`. Generated `ItemList.numberOfItems` must match the generated entries.

Do not add affiliations, locations, organization membership, service ownership or social profiles unless they are established facts.

## Durable sources

Edit generators and templates, then rebuild generated output.

| Output | Source |
|---|---|
| `projects/index.html` | `projects/templates/projects.template.html`, `projects/build-projects-page.js`, `projects/PROJECTS.json` |
| `references/index.html` | `references/templates/references.template.html`, `references/build-references-page.js`, `references/REFERENCES.json` |
| `genealogy.html` | `scripts-dev/build-genealogy.py` plus the projects and references datasets |
| `docs/**` | `docs-src/en/pages.json`, `docs-src/en/*.body.html`, `scripts-dev/build-functional-docs.cjs` |
| `docs/jsdoc/**` | JSDoc output followed by `scripts-dev/enrich-jsdoc-seo.cjs` |
| `codemap/codemap.html` | `codemap/codemap-template.html`, `scripts-dev/build-codemap-html.js` |

Root HTML pages are authored directly. `loader.html` also has localized title and description strings in `lab-js/i18n.js`.

## Crawler files

`web-files/sitemap.xml` and `web-files/robots.txt` are deployment sources. The sitemap lists canonical public routes and omits internal utilities. The installer copies these files to the deployed root. Add new public routes to the sitemap and keep the robots sitemap URL canonical.

## Build and validation

From the repository root:

```sh
npm run update:projects
npm run update:references
npm run update:genealogy
npm run docs:functional
npm run docs:rebuild
npm run codemap
```

After regeneration, check titles, descriptions, canonical URLs, JSON-LD, preview image paths and dimensions, and sitemap entries for the affected pages. After deployment, test representative URLs with a Schema.org validator and the relevant social preview debuggers.

`npm run htmls:install` replaces the sibling backend client interface before copying the site. Run it only when that deployment replacement is intended.

## External hosting

NINA or another organisation can serve the Ghostmaxxing interface from its own host and use the public backend of Ghostmaxxing. The hostname of the page is not the operator of each service that the page uses. Name each operator:

| Operation | Operator |
|---|---|
| The interface, the assets and the models | The host that serves the copy |
| The face comparison | The browser of the participant |
| The upload after consent, the public gallery and its media | The Ghostmaxxing public backend. `lab-js/backend-url.js` selects it |
| Ghòstati! workshops and Confidential Disclosure | NINA's Universal Union. Link its guidance |
| Receipt links and receipts in the browser | The origin of the page that the participant used. A receipt does not move to another host |

- Before a release on another host, test from that host: HTTPS and the camera permission, the asset paths, CORS, the content security policy, an upload and a deletion. A working local comparison does not show that the upload works.
- A page that the host wants in search results uses the address of the host in the canonical link, Open Graph, the structured data and the sitemap. For a copy without changes, decide if the canonical address is the upstream page. The origin of the backend does not select the canonical address.
- On sindacato.nina.watch, a link to the Makeup Lab that must keep the editorial page open uses `target="_blank" rel="noopener"`. Other external links need a clear label, not a new tab.

## External references

- Open Graph protocol: <https://ogp.me/>
- Schema.org: <https://schema.org/>
- Google structured-data policies: <https://developers.google.com/search/docs/appearance/structured-data/sd-policies>
- Sitemaps protocol: <https://www.sitemaps.org/protocol.html>
