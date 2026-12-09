# Security Policy

## Reporting a vulnerability

Report privately to **privacy-ghostmaxxing@vecna.eu**, or open a [GitHub private security advisory](https://github.com/vecna/ghostmaxxing/security/advisories/new).
Please do not open a public issue for an unpatched vulnerability.

Expect an acknowledgement within 5 working days and an assessment within 15.
We will tell you when a fix ships and credit you unless you ask us not to.

## Scope

The tools are static pages. The face comparison runs in the browser. The server receives data in two cases only, each after consent: a clip that a user uploads for the gallery, and a summary that the Ghostyle Fuzzer publishes. [Data protection](https://ghostmaxxing.vecna.eu/data-protection.html) lists that data. The backend is a separate repository: [gstmxx-backend](https://github.com/vecna/gstmxx-backend).

**In scope**

- A path by which camera frames, descriptors, saved faces or thumbnails leave the browser without the consent of the user, or stay where the user does not expect them.
- XSS or injection in a page of this site.
- A weakness in the upload flow: consent, receipt or delete token.
- A way for a Ghostyle to read or send data that the documented interface does not give it.
- A supply-chain problem in the files below `lab-js/vendor/` or `styles/vendor/`.

**Out of scope**

- The model does not match a face, or a Ghostyle does not prevent a match. This is the subject of the project, not a defect.
- The confidential reporting channel. NINA operates it at https://raccontaci.nina.watch. Report a problem with the GlobaLeaks software to https://globaleaks.org, and a problem with the [NINA reporting page](https://sindacato.nina.watch/en/ghostati/report/) to NINA.
- A report from an automatic scanner without a demonstrated effect.
- A missing hardening header without a consequence that an attacker can use.

## A note on the Ghostyle threat model

A Ghostyle is JavaScript that runs in the browser of the user. For this reason, a maintainer reads the full file before a Ghostyle goes into the repository, and the tools load only the Ghostyles in the repository. A malicious Ghostyle is not a vulnerability. A way for a Ghostyle to go past the documented interface is a vulnerability.

## Machine-readable pointer

`/.well-known/security.txt` (RFC 9116) points here.
