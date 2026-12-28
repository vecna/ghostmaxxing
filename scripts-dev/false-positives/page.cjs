/**
 * @module false-positives/page
 * @description
 * Builds the method page of the false-positive analysis. Each number on the
 * page comes from a results file. A sentence that depends on a result is
 * selected from the result, not written by hand.
 *
 * The page has two sets of results. The generated faces come from
 * results.json of the synthetic face set, and the page shows their pictures.
 * The real persons come from results.public.json only (sums, rates,
 * histograms): the page has no picture, no name and no number of one person.
 * The page is also the text that a volunteer reads before the consent: the
 * consent text of the backend links to it.
 * The header and the footer are copied from data-protection.html when the
 * page is built.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const CHROME_SOURCE = path.join(ROOT, 'data-protection.html');
const SITE = 'https://ghostmaxxing.vecna.eu';
const PAGE_URL = `${SITE}/research-false-positives.html`;
/** The method page has the version of the package. The synthetic face set has its own version. */
const { version: PAGE_VERSION } = require('../../package.json');
/** Days before the backend deletes pictures that nobody accepted: PENDING_DAYS in gstmxx-backend, lib/face-sets.js. */
const PENDING_DAYS = 30;
const faceSet = require('../localfuzzer/face-set-core.cjs');
/** Gallery sizes of the figure. The table has the larger sizes. */
const CHART_SIZES = [1, 3, 10, 30, 100, 300, 1000, 3000, 10000];

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dist = (v) => (v === null || v === undefined ? 'no value' : v.toFixed(2));
const pct = (v, digits = 1) => (v === null || v === undefined ? 'no value' : `${(v * 100).toFixed(digits)} %`);
const int = (v) => Number(v).toLocaleString('en-GB');
/** A small rate as a percentage with enough digits to show it. */
function rate(v) {
   if (v === null || v === undefined) return 'no value';
   if (v === 0) return '0 %';
   const p = v * 100;
   return `${p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p >= 0.1 ? p.toFixed(2) : p.toPrecision(2)} %`;
}

/** Header and footer of the site, from a hand-written page. */
function siteChrome() {
   const html = fs.readFileSync(CHROME_SOURCE, 'utf8');
   const header = html.match(/<header class="gm-site-header[\s\S]*?<\/header>/);
   const footer = html.match(/<footer class="gm-site-footer[\s\S]*?<\/footer>/);
   if (!header || !footer) throw new Error('data-protection.html: site header or footer not found');
   return { header: header[0], footer: footer[0] };
}

function figure(svg, caption) {
   return `<figure class="fp-panel">${svg}<figcaption>${caption}</figcaption></figure>`;
}

function table(caption, head, rows) {
   return `<div class="fp-table-wrap" tabindex="0" role="region" aria-label="${esc(caption)}"><table class="fp-table"><caption>${esc(caption)}</caption><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function face(src, label, synthetic, alt) {
   return `<li class="fp-face"><img src="${src}" width="512" height="512" alt="${esc(alt)}">${label ? `<span class="fp-face__label">${esc(label)}</span>` : ''}${synthetic ? '<span class="fp-face__tag">AI Gen</span>' : ''}</li>`;
}

/** The poses of the 3 × 3 figure. */
const GRID_KEYS = ['front', 'left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'];

/**
 * The figures, the tables and the sentences of one set of results. The page
 * uses it for the generated faces, and one more time for the real persons.
 *
 * @param {object} R results.json of a synthetic face set, or results.public.json of real persons
 * @param {object} figures figures.mjs
 * @param {{synthetic: boolean, tag?: string, map: ?{clean: {front: number[], poses: number[][]}[], ghostyles: object}}} options
 *   `tag` goes at the end of each caption, to tell two sets of results apart.
 */
function resultBlocks(R, figures, { synthetic, tag = '', map = null }) {
   const { COLOURS } = figures;
   const T = R.matchThreshold;
   const c060 = R.clean.thresholds[0];
   const ghostyles = R.ghostyles;
   const dashOf = (k) => figures.GHOSTYLE_DASHES[k % figures.GHOSTYLE_DASHES.length];
   // A pose with no value (not in the face set, or a group too small to show) gives no figure.
   const hasGrid = GRID_KEYS.slice(1).every((key) => R.clean.byPose[key] && R.clean.byPose[key].own);

   // ---- sentences that depend on the results
   const strongest = [...ghostyles].sort((a, b) => (b.thresholds[0].outcomeShare.correct ?? 0) - (a.thresholds[0].outcomeShare.correct ?? 0)).pop();
   const wrongClean = c060.outcomeShare.wrongPerson;
   const wrongMax = Math.max(...ghostyles.map((g) => g.thresholds[0].outcomeShare.wrongPerson));
   const range = (values, format) => { const lo = Math.min(...values); const hi = Math.max(...values); return format(lo) === format(hi) ? format(lo) : `${format(lo)} to ${format(hi)}`; };
   const signed = (v) => (Math.abs(v) < 0.005 ? '0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`);
   const ownShifts = ghostyles.map((g) => g.paired.shiftOwn.median);
   const otherShifts = ghostyles.map((g) => g.paired.shiftMeanOther.median);
   const othersStay = Math.max(...otherShifts.map(Math.abs)) < 0.05;
   const ownMoves = Math.min(...ownShifts) > 0.05;
   const rank1Min = Math.min(...ghostyles.map((g) => g.rank1));
   const whereSentence = `With a Ghostyle, the median own distance changes by ${range(ownShifts, signed)}. The median distance to all the other persons changes by ${range(otherShifts, signed)}.${othersStay && ownMoves
      ? ' Thus the painted face does not go towards the other persons: its distance from them stays almost the same. It goes away from its own template, until that template is one face among the others.'
      : ''}`;
   const rankSentence = rank1Min < R.clean.rank1
      ? `For the clean probes, the template of the true identity is the nearest template in ${pct(R.clean.rank1)} of the searches. With a Ghostyle this share is ${range(ghostyles.map((g) => g.rank1), pct)}. In this sense the statement of the question is true for this face set: a painted face is frequently nearer to the template of a different person than to its own. The cause is the larger own distance, not a smaller other distance.`
      : `For the clean probes, the template of the true identity is the nearest template in ${pct(R.clean.rank1)} of the searches. With a Ghostyle this share does not decrease: ${range(ghostyles.map((g) => g.rank1), pct)}.`;
   const tooAlike = synthetic ? ' The generated faces are more alike than real faces, thus this share is too large here.' : '';
   const wrongSentence = wrongMax > wrongClean
      ? `At the threshold, the share of searches that return a wrong person is ${pct(wrongClean)} for the clean faces and ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.wrongPerson), pct)} with a Ghostyle.${tooAlike} The share of painted probes with no match or no face is ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.noMatch + g.thresholds[0].outcomeShare.noFace), pct)}.`
      : `With a Ghostyle, the share of searches that return a wrong person does not increase: it is ${pct(wrongClean)} for the clean faces and ${pct(wrongMax)} at most with a Ghostyle.`;
   const wearerRows = ghostyles.map((g) => { const t = g.wearers.thresholds[0]; return { g, t }; });
   const wearersUp = wearerRows.filter(({ t }) => t.fmr !== null && t.fmr > c060.fmr).length;
   const wearersSentence = wearersUp === ghostyles.length
      ? `For each Ghostyle, two different persons with the same Ghostyle are matched more frequently than two clean persons: the false match rate goes from ${rate(c060.fmr)} to ${range(wearerRows.map(({ t }) => t.fmr), rate)}. The paint is the same on the two faces, and the model reads a part of it as the face.`
      : wearersUp === 0
         ? 'For each Ghostyle, two different persons with the same Ghostyle are not matched more frequently than two clean persons.'
         : `For ${wearersUp} of ${ghostyles.length} Ghostyles, two different persons with the same Ghostyle are matched more frequently than two clean persons.`;

   // ---- figures
   const histClean = figures.distanceHistogram([
      { name: 'own distance: same identity', colour: COLOURS.own, bins: R.clean.histogram.own },
      { name: 'other distance: different identities', colour: COLOURS.other, bins: R.clean.histogram.other },
   ], R.histogramSpec, { label: `Histogram of the own distances and the other distances of the clean faces${tag}`, threshold: T });

   const grid = hasGrid ? figures.poseGrid(Object.fromEntries(GRID_KEYS.map((key) => {
      if (key === 'front') return [key, { value: 0, note: 'the template' }];
      const p = R.clean.byPose[key];
      return [key, { value: p.own.median, note: `median own distance ${dist(p.own.median)}, 95th percentile ${dist(p.own.p95)}, matched ${pct(p.matched)}` }];
   })), { label: `Median own distance of the clean faces for each head pose${tag}`, caption: 'median distance from the frontal template, clean faces', max: T }) : '';

   const sizeLines = R.extrapolation.filter((e) => e.threshold >= 0.45).map((e) => ({
      name: `threshold ${e.threshold.toFixed(2)}`,
      dashed: false,
      values: CHART_SIZES.map((size) => ({ size, value: e.fmr > 0 ? 1 - (1 - e.fmr) ** size : null })),
   }));
   const sizeChart = figures.gallerySizeChart(sizeLines, { label: `Probability of one false match or more in one search, for each gallery size and threshold${tag}` });

   const outcomeChart = figures.outcomeBars([
      { name: 'clean faces', share: c060.outcomeShare },
      ...ghostyles.map((g) => ({ name: g.name, share: g.thresholds[0].outcomeShare })),
   ], { label: `Result of the search at the match threshold ${T.toFixed(2)}, clean and with each Ghostyle${tag}` });

   const histGhost = figures.distanceHistogram([
      { name: 'clean', colour: COLOURS.own, bins: R.clean.histogram.own },
      ...ghostyles.map((g, k) => ({ name: g.name, colour: COLOURS.ghostyle, dash: dashOf(k), bins: g.histogram.own })),
   ], R.histogramSpec, { label: `Histogram of the own distance, clean and with each Ghostyle${tag}`, threshold: T });

   // The map is not in each results file: the public file of real persons has it only on request.
   let mapChart = '';
   if (map) {
      const arrows = [];
      map.ghostyles[strongest.id].slice(0, 12).forEach((painted, i) => {
         painted.poses.forEach((to, k) => { const from = map.clean[i].poses[k]; if (to && from) arrows.push({ from, to }); });
      });
      mapChart = figures.descriptorMap(map.clean, arrows, { label: `Map of the descriptors on two axes${tag}`, arrowColour: COLOURS.ghostyle, arrowName: `${strongest.name}: ${Math.min(12, map.clean.length)} identities, clean → painted` });
   }

   // ---- tables
   const fmrTable = table(`Clean faces: false matches for each threshold, and the effect of the gallery size${tag}`, ['Threshold', 'False matches', 'False match rate', 'Gallery of 100', 'Gallery of 1,000'],
      R.extrapolation.map((e) => {
         const t = R.clean.thresholds.find((x) => x.threshold === e.threshold);
         const cell = (size) => (e.fmr > 0 ? pct(e.fpir[size]) : `below ${pct(1 - (1 - e.fmrUpperIfZero) ** size)}`);
         return [e.threshold.toFixed(2), `${int(t.falseMatches)} of ${int(t.comparisons)}`, e.fmr > 0 ? rate(e.fmr) : `0, thus below ${rate(e.fmrUpperIfZero)}`, cell(100), cell(1000)];
      }));

   const outcomeTable = table(`Result of the search at the match threshold ${T.toFixed(2)}${tag}`, ['Probes', 'Correct person', 'Wrong person', 'No match', 'No face found', 'Median own distance'],
      [['clean faces', R.clean], ...ghostyles.map((g) => [esc(g.name), g])].map(([name, s]) => {
         const o = s.thresholds[0].outcomeShare;
         return [name, pct(o.correct), pct(o.wrongPerson), pct(o.noMatch), pct(o.noFace), dist(s.own.median)];
      }));

   const whereTable = table(`Median change of the distance when a Ghostyle is on the face, against the clean image of the same identity and pose${tag}`, ['Ghostyle', 'Pairs', 'Own distance', 'Nearest other person', 'All other persons', 'Probes that moved nearer to another person'],
      ghostyles.map((g) => [esc(g.name), int(g.paired.n), signed(g.paired.shiftOwn.median), signed(g.paired.shiftNearestOther.median), signed(g.paired.shiftMeanOther.median), pct(g.paired.movedNearerToAnother)]));

   const rankTable = table(`Rank of the true identity in the gallery. The threshold is not used${tag}`, ['Probes', 'True identity is the nearest', 'Other persons that are nearer, mean share', 'Gallery where one other person is nearer'],
      [['clean faces', R.clean], ...ghostyles.map((g) => [esc(g.name), g])].map(([name, s]) => [name, pct(s.rank1), rate(s.meanShareNearer), s.displacingGallery ? `about ${int(s.displacingGallery)}` : `more than ${int(R.counts.enrolled - 1)}`]));

   const wearersTable = table(`Two different persons with the same Ghostyle, at the threshold ${T.toFixed(2)}${tag}`, ['Pair', 'Comparisons', 'False matches', 'False match rate', 'Median distance'],
      [['both clean', int(c060.comparisons), int(c060.falseMatches), rate(c060.fmr), dist(R.clean.other.median)],
         ...wearerRows.map(({ g, t }) => [`both with ${esc(g.name)}`, int(t.comparisons), int(t.falseMatches), rate(t.fmr), dist(g.wearers.other.median)])]);

   const operatorTable = table(`The choice of the operator: each threshold gives a share of missed persons and a share of searches with a false match${tag}`, ['Threshold', 'Searches with a false match', 'Missed: clean', ...ghostyles.map((g) => `Missed: ${esc(g.name)}`)],
      R.clean.thresholds.map((t, k) => [t.threshold.toFixed(2), pct(t.probesWithFalseMatch), pct(t.missRate), ...ghostyles.map((g) => pct(g.thresholds[k].missRate))]));

   // By the head turn from the frontal picture. A group too small to show has its size only.
   const turnName = (bin) => (bin.to === null ? `${bin.from} degrees or more` : `${bin.from} to ${bin.to} degrees`);
   // Results of statistics version 0.1 have no groups by head turn.
   const turnTable = !R.clean.byTurn ? '' : table(`Clean probes by the head turn from the frontal picture${tag}`, ['Head turn', 'Probes', 'No face found', 'Median own distance', '95th percentile', `Matched at ${T.toFixed(2)}`],
      R.clean.byTurn.map((bin) => (bin.suppressed || !bin.probes
         ? [turnName(bin), bin.probes ? `fewer than ${5}` : '0', 'not shown', 'not shown', 'not shown', 'not shown']
         : [turnName(bin), int(bin.probes), int(bin.noFace), dist(bin.own.median), dist(bin.own.p95), pct(bin.matched)])));

   const shortItems = [
      `Two different clean faces are a false match in ${rate(c060.fmr)} of the comparisons at the threshold of ${T.toFixed(2)}.${synthetic ? ' This rate is for generated faces. It is too large for real faces.' : ''}`,
      `A head turn alone moves a clean face by a median distance of ${dist(R.clean.own.median)} from its frontal template.${synthetic ? ' A part of this distance comes from the generator, not from the head turn.' : ''}`,
      `A Ghostyle changes the own distance by ${range(ownShifts, signed)} and the distance to the other persons by ${range(otherShifts, signed)}. The result of the search is no match or no face for ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.noMatch + g.thresholds[0].outcomeShare.noFace), pct)} of the painted probes, and a wrong person for ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.wrongPerson), pct)}.`,
      `Two different persons with the same Ghostyle are a false match in ${range(wearerRows.map(({ t }) => t.fmr), rate)} of the comparisons.`,
   ];

   return {
      T, c060, ghostyles, hasGrid, range, signed, ownShifts, otherShifts, wearerRows,
      whereSentence, rankSentence, wrongSentence, wearersSentence,
      histClean, grid, sizeChart, outcomeChart, histGhost, mapChart,
      fmrTable, outcomeTable, whereTable, rankTable, wearersTable, operatorTable, turnTable, shortItems,
   };
}

/**
 * @param {{dataset: object, results: object, figures: object, datasetUrl: string, datasetPath: string,
 *   real: ?{results: object, url: ?string}, rules: {minIdentities: number, minCell: number, deadZone: number, turnBins: number[]}}} input
 *   `dataset` and `results` are the synthetic face set. `datasetUrl` is the URL of its folder for the pictures.
 *   `datasetPath` is the folder name for the commands. `real.results` is a public results file of real persons,
 *   checked with `assertPublicResults` (stats.mjs); `real.url` is its public address, if it has one.
 *   `rules` are the numbers of stats.mjs that the text gives.
 * @returns {string} The HTML page.
 */
function buildPage({ dataset, results, figures, datasetUrl, datasetPath, real = null, rules }) {
   const R = results;
   const P = real ? real.results : null;
   const { COLOURS } = figures;
   const chrome = siteChrome();
   const synthetic = Boolean(dataset.synthetic);
   const T = R.matchThreshold;
   const c060 = R.clean.thresholds[0];
   const ghostyles = R.ghostyles;
   const poseKeys = dataset.poses.map((p) => p.key);
   const hasGrid = ['front', 'left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'].every((k) => poseKeys.includes(k));
   const first = dataset.identities[0];
   const version = PAGE_VERSION;
   const title = 'False positives: how near are different faces?';
   const description = `Method and results of an experiment with ${P ? `${P.counts.identities} real persons and ` : ''}${R.counts.identities} ${synthetic ? 'generated ' : ''}faces: the distance between different persons for face-api, and what a Ghostyle changes in a search through many faces.`;

   const B = resultBlocks(R, figures, {
      synthetic,
      map: { clean: R.map.clean.map((poses) => ({ front: poses[poseKeys[0]], poses: poseKeys.slice(1).map((k) => poses[k]) })), ghostyles: Object.fromEntries(Object.entries(R.map.ghostyles).map(([id, list]) => [id, list.map((poses) => ({ front: poses[poseKeys[0]], poses: poseKeys.slice(1).map((k) => poses[k]) }))])) },
   });
   const { range, signed, ownShifts, otherShifts, wearerRows, whereSentence, rankSentence, wrongSentence, wearersSentence, histClean, grid, sizeChart, outcomeChart, histGhost, mapChart, fmrTable, outcomeTable, whereTable, rankTable, wearersTable, operatorTable } = B;

   const poseTable = table('Head poses: target and measured angle, in degrees', ['Pose', 'Target yaw', 'Measured yaw', 'Target pitch', 'Measured pitch', 'Median own distance', 'Matched at 0.60'],
      R.poses.map((p) => [p.key, p.targetYaw, p.measuredYaw, p.targetPitch, p.measuredPitch, p.key === poseKeys[0] ? 'template' : dist(R.clean.byPose[p.key].own.median), p.key === poseKeys[0] ? 'template' : pct(R.clean.byPose[p.key].matched)]));


   // ---- real persons: from the public numbers only
   const Q = P ? resultBlocks(P, figures, { synthetic: false, tag: ', real persons', map: P.map || null }) : null;
   const turnWords = rules.turnBins.map((from, k) => (k + 1 < rules.turnBins.length ? `${from} to ${rules.turnBins[k + 1]} degrees` : `${from} degrees or more`)).join(', ');
   let realSection;
   if (!P) {
      realSection = `
            <section id="real">
              <h2>Results with real persons</h2>
              <p><strong>There is no result yet.</strong> The first results come when ${rules.minIdentities} persons or more gave pictures and the research accepted them. Then this section gets the same tables and figures as the generated faces, and a comparison between the two face sets.</p>
            </section>`;
   } else {
      const pc = P.counts;
      const per = pc.imagesPerIdentity;
      const both = (label, format, a, b) => [label, format(a), format(b)];
      const compareTable = table(`Clean faces at the match threshold ${Q.T.toFixed(2)}: real persons and generated faces`, ['Measure', 'Real persons', 'Generated faces'], [
         ['Identities', int(pc.identities), int(R.counts.identities)],
         both('False match rate', rate, Q.c060.fmr, c060.fmr),
         both('Median own distance', dist, P.clean.own.median, R.clean.own.median),
         both('Median other distance', dist, P.clean.other.median, R.clean.other.median),
         both('Smallest other distance', dist, P.clean.other.min, R.clean.other.min),
         both('Decidability index', (v) => String(v), P.clean.dPrime, R.clean.dPrime),
         both('True identity is the nearest template', pct, P.clean.rank1, R.clean.rank1),
      ]);
      // "Less frequently" needs a clear difference: half the rate or less. A small difference can come from the size of the face set.
      const against = `${rate(Q.c060.fmr)} against ${rate(c060.fmr)}`;
      const compareSentence = Q.c060.fmr <= c060.fmr / 2
         ? `Two different real persons are a false match less frequently than two generated faces: ${against}. This agrees with the assumption that the generated faces are more alike than real faces.`
         : Q.c060.fmr < c060.fmr * 2
            ? `Two different real persons and two generated faces are a false match at a similar rate: ${against}. The difference is small for a face set of ${int(pc.identities)} persons. This face set does not show that the generated faces are more alike than real faces.`
            : `Two different real persons are a false match more frequently than two generated faces: ${against}. This face set contradicts the assumption that the generated faces are more alike than real faces.`;
      // The frontal pictures are the templates. A person can have one more picture near the frontal pose: that one is a probe.
      const ownOfPose = (key) => {
         const group = P.clean.byPose[key];
         if (key === 'front') return group && group.own ? `${dist(group.own.median)} (the ${int(group.probes)} that are not a template)` : 'template';
         return group && group.own ? dist(group.own.median) : 'not shown';
      };
      const poseRows = P.poses.map((p) => (p.suppressed
         ? [p.key, int(p.images), 'not shown', 'not shown', 'not shown']
         : [p.key, int(p.images), p.declaredYaw, p.declaredPitch, ownOfPose(p.key)]));
      const realPoseTable = table('Real persons: the pictures by the name of the pose, with the mean of their angles in degrees', ['Pose', 'Pictures', 'Mean yaw', 'Mean pitch', 'Median own distance'], poseRows);
      realSection = `
            <section id="real">
              <h2>Results with real persons</h2>
              <p>${int(pc.identities)} persons gave ${int(pc.images)} pictures: one frontal picture and from ${per.min - 1} to ${per.max - 1} other pictures for each person, with a median of ${per.median - 1}. ${Q.ghostyles.length} Ghostyles. Measured on ${esc(P.date)} with <code>${esc(P.measuredWith)}</code>. The page shows no picture of these persons, and no number for one person.</p>

              <h3 id="real-compare">1. Real persons and generated faces</h3>
              ${compareTable}
              <p>${compareSentence}</p>

              <h3 id="real-clean">2. Clean faces: own distance and other distance</h3>
              ${figure(Q.histClean, 'Each curve shows the share of its own comparisons. The two curves have different sizes.')}
              <p>The median own distance is ${dist(P.clean.own.median)}, and 95 % of the own distances are below ${dist(P.clean.own.p95)}. The median other distance is ${dist(P.clean.other.median)}. At the threshold of ${Q.T.toFixed(2)}, ${int(Q.c060.falseMatches)} of the ${int(Q.c060.comparisons)} other distances are false matches.</p>
              ${Q.fmrTable}
              ${figure(Q.sizeChart, 'Probability of one false match or more in one search of a person who is not in the gallery. Each value is a calculation from the measured false match rate, not a measurement of a gallery of that size.')}
              <p>This face set can measure a false match rate down to 1 in ${int(pc.otherComparisons)}. The comparisons come from ${int(pc.identityPairs)} pairs of persons, thus they are not independent.</p>

              <h3 id="real-pose">3. A head turn alone</h3>
              <p>The poses of real persons are not exact: see <a href="#method-real">the method</a>. The first table uses the head turn from the frontal picture. The second table uses the name of the pose.</p>
              ${Q.turnTable}
              ${realPoseTable}
              ${Q.grid ? figure(Q.grid, 'Each tile is one pose name, in the place where the person looks. A darker tile is a larger distance.') : ''}

              <h3 id="real-ghostyle">4. With a Ghostyle: the result of the search</h3>
              ${figure(Q.outcomeChart, `Gallery of ${int(pc.enrolled)} clean templates, match threshold ${Q.T.toFixed(2)}.`)}
              ${Q.outcomeTable}
              <p>${Q.wrongSentence}</p>
              ${figure(Q.histGhost, 'Own distance of the probes where a face is found. A probe with no face has no distance and is not in this figure.')}

              <h3 id="real-where">5. Where does the face go?</h3>
              ${Q.whereTable}
              <p>${Q.whereSentence}</p>
              ${Q.rankTable}
              <p>${Q.rankSentence}</p>
              ${Q.mapChart ? figure(Q.mapChart, `The descriptors on their first two principal components, which hold ${pct(P.map.varianceShare[0] + P.map.varianceShare[1], 0)} of the variance. Each point is two numbers of one picture. The persons are in a random order.`) : ''}

              <h3 id="real-wearers">6. Two persons with the same Ghostyle</h3>
              ${Q.wearersTable}
              <p>${Q.wearersSentence}</p>

              <h3 id="real-operator">7. The choice of the operator</h3>
              ${Q.operatorTable}
              ${real.url ? `<p>All the public numbers of this section are in <a href="${esc(real.url)}"><code>${esc(real.url)}</code></a>.</p>` : ''}
            </section>`;
   }

   const takePart = `
            <section id="take-part">
              <h2>Give pictures of your face to this research</h2>
              <p>The generated faces are more alike than real faces. Thus the research needs the faces of real persons. You can give pictures of your face if you are 18 or older. The pictures are used for this research and for nothing else.</p>
              <h3>What you do</h3>
              <p>There are two ways. The two have the same consent text. They send nothing before you look at the pictures and give your consent.</p>
              <ul>
                <li><a href="/join-research.html">Join the research</a> with the camera of a phone or a computer. The page takes ${faceSet.MAX_FRAMES} pictures at most: one frontal picture and eight other head poses.</li>
                <li>Run the <a href="/docs/guides/localfuzzer.html">Ghostyle Fuzzer</a> on a video of your face. It runs on your computer. After the job, select <strong>Show me the pictures first</strong>. The fuzzer cuts ${faceSet.MAX_FRAMES} pictures at most from your video: one frontal picture and the head poses that are most different. The <a href="/docs/guides/localfuzzer.html#face-set">guide</a> gives each step.</li>
              </ul>
              <h3>What the server does with the pictures</h3>
              <ul>
                <li>It looks for a face in each picture. It does not save a picture with no face or with more than one face. It removes the metadata of each picture.</li>
                <li>It keeps the pictures private. They are not on this website and not in the source code.</li>
                <li>A developer of the research looks at the pictures and accepts or rejects them. This does not happen at a fixed time. If nobody accepts the pictures in ${PENDING_DAYS} days, the server deletes them.</li>
                <li>You can delete your pictures at any time with the receipt that you get after you send them. Then the server also deletes the measurements that the research made from them.</li>
              </ul>
              <h3>What the research publishes</h3>
              <ul>
                <li>Numbers only: counts, rates and histograms. No picture of a face, no descriptor of a face, and no number for one person.</li>
                <li>No result before ${rules.minIdentities} persons. A group with fewer than ${rules.minCell} pictures shows its size only.</li>
              </ul>
              <p><a href="/data-protection.html#face-sets">Data protection</a> gives the full description of the data.</p>
            </section>`;

   // ---- faces
   const poseOrder = hasGrid ? ['up-left', 'up', 'up-right', 'left', 'front', 'right', 'down-left', 'down', 'down-right'] : poseKeys;
   const poseFaces = `<ul class="fp-faces fp-faces--poses">${poseOrder.map((key) => face(`${datasetUrl}/${first.images[key]}`, key, synthetic, `${synthetic ? 'Generated face' : 'Face'} ${first.id}, pose ${key}`)).join('')}</ul>`;
   const sampleFaces = `<ul class="fp-faces fp-faces--wide">${dataset.identities.slice(0, 12).map((identity) => face(`${datasetUrl}/${identity.images[poseKeys[0]]}`, identity.id, synthetic, `${synthetic ? 'Generated face' : 'Face'} ${identity.id}, frontal`)).join('')}</ul>`;
   const shown = (R.compositesFor || []).includes(first.id);
   const ghostFaces = shown ? `<ul class="fp-faces fp-faces--row">${[face(`${datasetUrl}/${first.images[poseKeys[0]]}`, 'clean', synthetic, `Face ${first.id}, clean`), ...ghostyles.map((g) => face(`${datasetUrl}/composites/${g.id}/${first.id}/${poseKeys[0]}.jpg`, g.name, synthetic, `Face ${first.id} with the Ghostyle ${g.name}`))].join('')}</ul>` : '';
   const generator = dataset.generator || {};

   const syntheticNote = P
      ? `<p><strong>This page has two sets of results: ${int(P.counts.identities)} real persons who gave pictures of their face, and ${int(R.counts.identities)} generated faces.</strong> Each number is true for its face set, this model and these Ghostyles. The generated faces are more alike than real faces: see <a href="#assumptions">Assumptions</a>.</p>`
      : `<p><strong>The results on this page are for generated faces, not real persons. Read each number as a test of the method.</strong> The generated faces are more alike than real faces: see <a href="#assumptions">Assumptions</a>.</p>
              <p>The research now collects the faces of real persons who give consent. There is no result with real persons yet. <a href="/join-research.html">Join the research</a>, or first read <a href="#take-part">what happens to the pictures</a>.</p>`;

   const body = `
            <span class="content-page__kicker">research · version ${esc(version)}</span>
            <h1>${esc(title)}</h1>
            <p class="content-page__lead">
              A collision, or false positive, occurs when a face-recognition model matches the faces of two different persons. This page gives the method and the results of one experiment. The experiment measures the distance between the faces of different persons for the face-recognition model of the lab. Then it measures what a <a href="/docs/glossary/#ghostyle">Ghostyle</a>, a makeup pattern in a JavaScript file, changes when a face is searched in a gallery of many persons.
            </p>
            <div class="fp-status">
              ${syntheticNote}
              <p>Generated faces: ${int(R.counts.identities)} identities, ${R.counts.posesPerIdentity} images for each identity, ${ghostyles.length} Ghostyles. Measured on ${esc(R.date)} with <code>${esc(R.measuredWith)}</code>. This is version ${esc(dataset.version)} of the generated face set.</p>
            </div>
${takePart}

            <section id="question">
              <h2>The question</h2>
              <p>The Makeup Lab compares your face with one saved face. A surveillance system does a different operation: it searches one face in a gallery of many persons. These are the three questions of the experiment:</p>
              <ol>
                <li>How near are two different persons with no makeup?</li>
                <li>How much does a head turn move a face with no makeup?</li>
                <li>A Ghostyle moves a face away from its saved face. Where does the face go: nearer to another person, or away from all the persons?</li>
              </ol>
              <p>The third question tests one statement: "a face at distance 0.5 from its saved face is, in a large gallery, nearer to a different person". If the statement is true, a Ghostyle makes false positives. If it is false, a Ghostyle makes missed persons.</p>
            </section>

            <section id="short">
              <h2>The short answer</h2>
              ${Q ? `<p><strong>With ${int(P.counts.identities)} real persons:</strong></p>
              <ol>${Q.shortItems.map((item) => `<li>${item}</li>`).join('')}</ol>
              <p><strong>With ${int(R.counts.identities)} generated faces:</strong></p>` : '<p><strong>With generated faces only.</strong> There is no result with real persons yet.</p>'}
              <ol>
                ${B.shortItems.map((item) => `<li>${item}</li>`).join('\n                ')}
              </ol>
              <p>The details and the limits are in ${Q ? '<a href="#real">Results with real persons</a>, ' : ''}<a href="#results">Results with generated faces</a> and <a href="#assumptions">Assumptions</a>.</p>
            </section>

            <section id="words">
              <h2>The words of this page</h2>
              <ul>
                <li><strong>Template</strong>: the <a href="/docs/glossary/#descriptor">descriptor</a> of the clean frontal image of one identity. The gallery is the set of all the templates.</li>
                <li><strong>Probe</strong>: one image with the head turned, clean or with a Ghostyle. The system searches each probe in the gallery.</li>
                <li><strong>Own distance</strong>: the distance from a probe to the template of the same identity.</li>
                <li><strong>Other distance</strong>: the distance from a probe to the template of a different identity.</li>
                <li><strong>False match</strong>: an other distance at or below the threshold.</li>
              </ul>
              <p>A search has one of four results. The rule is the rule of the Makeup Lab: the nearest template wins, if its distance is at or below the <a href="/docs/glossary/#match-threshold">match threshold</a> of ${T.toFixed(2)}.</p>
              <ul class="fp-key">
                <li style="--fp-key:${COLOURS.own}"><strong>Correct person</strong>: the nearest template is the template of the same identity.</li>
                <li style="--fp-key:${COLOURS.other}"><strong>Wrong person</strong>: the nearest template is the template of a different identity. This is a false positive.</li>
                <li style="--fp-key:${COLOURS.noMatch}"><strong>No match</strong>: all the templates are above the threshold.</li>
                <li style="--fp-key:var(--gm-no-face-fine)"><strong>No face found</strong>: the detector finds no face, thus there is no descriptor.</li>
              </ul>
            </section>

            <section id="method">
              <h2>Method</h2>
              <h3>1. The face set</h3>
              <p>The face set has ${int(R.counts.identities)} identities. Each identity has one frontal image and ${R.counts.posesPerIdentity - 1} images with the head turned, as if the person looks at the sides and the corners of the picture.${synthetic ? ` A StyleGAN2 generator made each face. To turn the head, the script moves the face along two directions of the generator that change the yaw and the pitch. It then measures the head pose with MediaPipe and keeps an identity only if each pose is within ${generator.selection ? generator.selection.poseToleranceDeg : 5} degrees of its target.${generator.frameScale ? ` The generated picture is in a grey frame and has ${Math.round(generator.frameScale * 100)} % of the width of the image, because the detector of the lab does not find a face that fills the picture.` : ''}` : ''}</p>
              <figure class="fp-panel">${poseFaces}<figcaption>The ${R.counts.posesPerIdentity} images of identity ${esc(first.id)}. The centre is the template.</figcaption></figure>
              <figure class="fp-panel">${sampleFaces}<figcaption>The templates of the first 12 identities.</figcaption></figure>
              ${synthetic && generator.selection ? `<p>The generator made ${int(generator.fit.samples)} random faces to find the two directions. ${int(generator.selection.candidates)} faces got the nine poses. The script did not keep a face in three cases: one pose was more than ${generator.selection.poseToleranceDeg} degrees from its target (${int(generator.selection.rejected.pose)} faces), the detector of the lab did not find the face in one image (${int(generator.selection.rejected.detector)} faces), or the face-api age model gave an age below ${generator.selection.minAge} (${int(generator.selection.rejected.age)} faces). The face set has no faces of children.</p>` : ''}
              ${poseTable}

              <h3>2. The measurement</h3>
              <p>A headless browser opens each image with the face-api build and the weights of the lab. The detector options are the options of the tools. If the detector finds no face, the script tries one more time with a detector score of 0.1, as the Ghostyle Fuzzer does. Each face gives a descriptor of 128 numbers. The distance between two descriptors is the Euclidean distance.</p>

              <h3>3. The Ghostyles</h3>
              <p>The script paints each Ghostyle on each image with the renderer of the Ghostyle Editor, on the MediaPipe mesh of the face. Then it measures the painted image in the same way. The paint is digital: no person has real makeup.</p>
              ${ghostFaces ? `<figure class="fp-panel">${ghostFaces}<figcaption>Identity ${esc(first.id)}, clean and with each Ghostyle.</figcaption></figure>` : ''}
              <ul>${ghostyles.map((g) => `<li><strong>${esc(g.name)}</strong>: <code>${esc(g.file)}</code></li>`).join('')}</ul>
              <p>The Ghostyle Fuzzer found these Ghostyles on the video of one person. This experiment puts them on other faces with no change.</p>

              <h3>4. The search</h3>
              <p>The gallery of the generated faces has the ${int(R.counts.enrolled)} templates. Each of the ${int(R.counts.cleanProbes)} clean probes and each painted probe is compared with all the templates: one own distance and ${int(R.counts.enrolled - 1)} other distances for each probe. The clean probes give ${int(R.counts.otherComparisons)} other distances.</p>

              <h3 id="method-real">5. The faces of real persons</h3>
              <p>A person records a video for the Ghostyle Fuzzer and turns the head. The fuzzer measures the head angles of each frame with MediaPipe, and it keeps one sharp frame for each pose. For the research it cuts a square around the face. The face takes ${Math.round(faceSet.FACE_SHARE * 100)} % of the side of the square, because the detector of the lab loses a face that fills the picture. Where the square goes out of the video frame, it is grey.</p>
              <p>The frontal picture is the template of the person. Each other picture is a probe. A person can have fewer than ${faceSet.MAX_FRAMES} pictures. A person with the frontal picture only is in the gallery and has no probe.</p>
              <p>The poses of real persons are not exact, and two persons do not have the same poses. Thus the analysis uses the measured angles in two ways. It gives each picture the name of a pose: an angle below ${rules.deadZone} degrees is "not turned". And it puts each probe in a group by the head turn from the frontal picture: ${turnWords}.</p>
              <p>The measurement and the search are the same as for the generated faces, with two differences. The script saves no painted picture of a real person. And it saves no descriptor and no number of one person: the descriptors stay in the memory of the computer during the analysis. The script writes one file, with sums, rates and histograms only, and this page is made from it.</p>
            </section>

${realSection}

            <section id="results">
              <h2>Results with generated faces</h2>

              <h3 id="result-clean">1. Clean faces: own distance and other distance</h3>
              ${figure(histClean, 'Each curve shows the share of its own comparisons. The two curves have different sizes.')}
              <p>The median own distance is ${dist(R.clean.own.median)}, and 95 % of the own distances are below ${dist(R.clean.own.p95)}. The median other distance is ${dist(R.clean.other.median)}. The smallest other distance is ${dist(R.clean.other.min)}. At the threshold of ${T.toFixed(2)}, ${int(c060.falseMatches)} of the ${int(c060.comparisons)} other distances are false matches: a false match rate of ${rate(c060.fmr)}.</p>
              <p>The decidability index, which is the distance between the two means divided by the pooled standard deviation, is ${R.clean.dPrime}.</p>

              <h3 id="result-pose">2. A head turn alone</h3>
              ${grid ? figure(grid, 'Each tile is one head pose, in the place where the person looks. A darker tile is a larger distance.') : ''}
              <p>With no makeup, the median own distance is ${dist(R.clean.own.median)}: this is the distance between a face with the head turned and its frontal template. For all the pairs of images of one identity, the median distance is ${dist(R.clean.intra.median)}. ${pct(c060.missRate)} of the clean probes are above the threshold: for these probes the head turn alone stops the match.</p>

              <h3 id="result-gallery">3. False matches and the size of the gallery</h3>
              <p>A search in a gallery of N persons is N comparisons. If the false match rate of one comparison is FMR, the probability of one false match or more in one search is 1 − (1 − FMR)<sup>N</sup>. NIST uses this relation for systems that do no correction for the gallery size. face-api does none.</p>
              ${fmrTable}
              ${figure(sizeChart, 'Probability of one false match or more in one search of a person who is not in the gallery. Each value is a calculation from the measured false match rate, not a measurement of a gallery of that size.')}
              <p>The face set can measure a false match rate down to 1 in ${int(R.counts.otherComparisons)}. The ${int(R.counts.otherComparisons)} comparisons come from ${int(R.counts.identityPairs)} pairs of identities, thus they are not independent. Read the small rates as an order of magnitude.</p>

              <h3 id="result-ghostyle">4. With a Ghostyle: the result of the search</h3>
              ${figure(outcomeChart, `Gallery of ${int(R.counts.enrolled)} clean templates, match threshold ${T.toFixed(2)}.`)}
              ${outcomeTable}
              <p>${wrongSentence}</p>
              <p>For ${range(ghostyles.map((g) => g.weak / g.probes), pct)} of the painted probes, the detector finds the face only on the second try, with the score of 0.1. A system that does not try again loses these faces too.</p>
              ${figure(histGhost, 'Own distance of the probes where a face is found. A probe with no face has no distance and is not in this figure.')}

              <h3 id="result-where">5. Where does the face go?</h3>
              ${whereTable}
              <p>${whereSentence} ${range(ghostyles.map((g) => g.paired.movedNearerToAnother), pct)} of the painted probes are nearer to their nearest other person than the clean probe was.</p>
              ${rankTable}
              <p>${rankSentence}</p>
              ${figure(mapChart, `The descriptors on their first two principal components, which hold ${pct(R.map.varianceShare[0] + R.map.varianceShare[1], 0)} of the variance. The picture shows which faces are near. It does not measure the distances: use the histograms for that.`)}

              <h3 id="result-wearers">6. Two persons with the same Ghostyle</h3>
              <p>If many persons wear one Ghostyle, the system can also compare two painted faces. Here each painted probe is compared with the painted frontal image of each other identity.</p>
              ${wearersTable}
              <p>${wearersSentence}</p>

              <h3 id="result-operator">7. The choice of the operator</h3>
              <p>An operator can lower the threshold to get fewer false matches. Then the system misses more persons. The table gives the two shares for a gallery of ${int(R.counts.enrolled)} persons.</p>
              ${operatorTable}
            </section>

            <section id="assumptions">
              <h2>Assumptions</h2>
              <ul>
                ${synthetic ? `<li><strong>The faces are generated.</strong> Research on synthetic faces reports that they have less variation in one identity and less separation between identities than real faces. In this face set the false match rate at ${T.toFixed(2)} is ${rate(c060.fmr)}. The author of the model reports an accuracy of 99.38 % on pairs of real photos at the same threshold. Thus the generated faces are more alike than real faces, and the false matches on this page are too many.</li>
                <li><strong>One identity is not exactly one face.</strong> The two pose directions also change other properties of a generated face, for example glasses or the mouth. This makes the own distances larger than a real head turn does.</li>
                <li><strong>The generator learned from photos of real persons</strong> (FFHQ, from Flickr). No image on this page is one of those persons.</li>` : ''}
                <li><strong>The paint is digital.</strong> A painted image has no shadow, no skin texture and no camera noise on the paint. One study of adversarial makeup measured a larger effect for digital makeup than for real makeup. Read the Ghostyle results as an upper limit.</li>
                <li><strong>One model.</strong> The results are for the face-api model of the lab, which is the dlib ResNet model with a descriptor of 128 numbers. A commercial system has a different model and a different threshold.</li>
                <li><strong>One image is the template.</strong> A real gallery can have more than one image for each person.</li>
                <li><strong>Small gallery.</strong> ${int(R.counts.enrolled)} identities give ${int(R.counts.identityPairs)} pairs of identities. The values for larger galleries are a calculation.</li>
              </ul>
              <h3>For the real persons</h3>
              <ul>
                <li><strong>The persons choose to take part.</strong> They are not a sample of a population. The research does not record the age, the sex or the skin colour of a person, thus it cannot say if the face set is balanced.</li>
                <li><strong>Each person has a different camera and a different light.</strong> This is nearer to a real case than one studio, and it is less controlled.</li>
                <li><strong>The poses are approximate.</strong> Two persons do not have the same poses and not the same number of pictures.</li>
                <li><strong>The research cannot prove who is in a picture.</strong> A developer looks at each face set and rejects the ones that are not one real face. The developer cannot know if the sender is that person.</li>
                <li><strong>A person can delete the pictures.</strong> Then the numbers of the next version do not have that person, and the two versions are not for the same face set.</li>
              </ul>
              <p>The limits of all the results of the lab are in <a href="/docs/understand/#limits">Why a result is not a guarantee</a>.</p>
            </section>

            <section id="repeat">
              <h2>Do the experiment again</h2>
              <p>The images, the measurements and the results are not in the site repository. They are in the backend repository, <code>gstmxx-backend</code>. With the two repositories in one folder, the path from the site repository is <code>${esc(datasetPath)}/</code>. The backend gives the images to this page. The scripts are in <code>scripts-dev/false-positives.cjs</code> and <code>scripts-dev/false-positives/</code> of the site repository.</p>
              <pre><code>node scripts-dev/false-positives.cjs measure --dataset ${esc(datasetPath)}
node scripts-dev/false-positives.cjs analyse --dataset ${esc(datasetPath)}
node scripts-dev/false-positives.cjs page    --dataset ${esc(datasetPath)}</code></pre>
              <p>To use other faces, make a folder with the images and a <code>dataset.json</code> file. <code>tutorials/face-sets.md</code> in the backend repository gives the format and the rules for the images of real persons.</p>
              <p>The pictures of the real persons are private, and their descriptors are not saved. You cannot get them. ${real && real.url ? `Their public numbers are in <a href="${esc(real.url)}"><code>${esc(real.url)}</code></a>. ` : ''}The rules for the public numbers are in <code>publicResults</code> of <code>scripts-dev/false-positives/stats.mjs</code>.</p>
            </section>

            <section id="sources">
              <h2>Sources</h2>
              <ul>
                <li>P. Grother, <a href="https://pages.nist.gov/frvt/reports/demographics/implications_for_1N.pdf">Relating 1:1 and 1:N false positive rates</a>, NIST, 2022. The relation between the false match rate and the gallery size.</li>
                <li>D. King, <a href="https://blog.dlib.net/2017/02/high-quality-face-recognition-with-deep.html">High Quality Face Recognition with Deep Metric Learning</a>, 2017. The model, the threshold of 0.6 and the accuracy on LFW.</li>
                <li>M. Ngan, P. Grother, K. Hanaoka, <a href="https://www.nist.gov/news-events/news/2020/12/face-recognition-software-shows-improvement-recognizing-masked-faces">Face recognition accuracy with face masks</a>, NIST, 2020. False matches when the two faces have a mask.</li>
                <li>N. Guetta and others, <a href="https://arxiv.org/abs/2109.06467">Dodging Attack Using Carefully Crafted Natural Makeup</a>, 2021. Digital makeup and real makeup.</li>
                <li>H. Qiu and others, <a href="https://arxiv.org/abs/2108.07960">SynFace: Face Recognition with Synthetic Data</a>, 2021. The difference between synthetic and real faces.</li>
                ${synthetic ? '<li>T. Karras and others, <a href="https://arxiv.org/abs/1912.04958">Analyzing and Improving the Image Quality of StyleGAN</a>, 2020. The generator. The weights are from the <a href="https://github.com/TencentARC/GFPGAN">GFPGAN</a> release.</li>' : ''}
              </ul>
            </section>
`;

   return `<!doctype html>
<html lang="en">

  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${PAGE_URL}" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="theme-color" content="#0a0a08" />
    <link rel="icon" type="image/svg+xml" href="/images/logo/mark-favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/images/logo/favicon-32.png" />
    <link rel="apple-touch-icon" href="/images/logo/favicon-180.png" />

    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${PAGE_URL}" />
    <meta property="og:image" content="${SITE}/images/social/ghostmaxxing-generic.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Ghostmaxxing: test face-recognition camouflage in your browser." />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', '@id': `${PAGE_URL}#webpage`, url: PAGE_URL, name: title, description, author: { '@type': 'Person', name: 'vecna', url: 'https://me.vecna.eu' } }, null, 2).replace(/</g, '\\u003c')}
    </script>

    <link rel="stylesheet" href="/styles/styles.css" />
    <link rel="stylesheet" href="/styles/pages.css" />
    <link rel="stylesheet" href="/styles/content-pages.css" />
    <link rel="stylesheet" href="/styles/research-false-positives.css" />
  </head>

  <body>

    <!-- Written by scripts-dev/false-positives.cjs page. Do not edit: change scripts-dev/false-positives/page.cjs. -->
    <!-- NAVIGATION and FOOTER: copied from data-protection.html when the page is built. -->
${chrome.header}

    <main class="editorial-homepage content-page fp-page">
      <div class="editorial-homepage__shell">
        <div class="content-page__layout">
          <article class="content-page__body gm-prose">
${body}
          </article>
        </div>
      </div>
    </main>

${chrome.footer}
    <script src="/pages-js/nav.js" defer></script>
  </body>
</html>
`;
}

module.exports = { buildPage };
