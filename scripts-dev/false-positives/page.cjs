/**
 * @module false-positives/page
 * @description
 * Builds the method page of the false-positive analysis from results.json.
 * Each number on the page comes from the results file. A sentence that
 * depends on a result is selected from the result, not written by hand.
 * The header and the footer are copied from data-protection.html when the
 * page is built.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const CHROME_SOURCE = path.join(ROOT, 'data-protection.html');
const SITE = 'https://ghostmaxxing.vecna.eu';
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

/**
 * @param {{dataset: object, results: object, figures: object, datasetUrl: string, datasetPath: string}} input
 *   `datasetUrl` is the URL of the face set folder for the pictures. `datasetPath` is the folder name for the commands.
 * @returns {string} The HTML page.
 */
function buildPage({ dataset, results, figures, datasetUrl, datasetPath }) {
   const R = results;
   const { COLOURS } = figures;
   const chrome = siteChrome();
   const synthetic = Boolean(dataset.synthetic);
   const T = R.matchThreshold;
   const c060 = R.clean.thresholds[0];
   const ghostyles = R.ghostyles;
   const colourOf = (k) => COLOURS.ghostyles[k % COLOURS.ghostyles.length];
   const poseKeys = dataset.poses.map((p) => p.key);
   const hasGrid = ['front', 'left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'].every((k) => poseKeys.includes(k));
   const first = dataset.identities[0];
   const version = dataset.version;
   const title = 'False positives: how near are different faces?';
   const description = `Method and first results of an experiment with ${R.counts.identities} ${synthetic ? 'generated ' : ''}faces: the distance between different persons for face-api, and what a Ghostyle changes in a search through many faces.`;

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
   ], R.histogramSpec, { label: 'Histogram of the own distances and the other distances of the clean faces', threshold: T });

   const grid = hasGrid ? figures.poseGrid(Object.fromEntries(poseKeys.map((key) => {
      if (key === 'front') return [key, { value: 0, note: 'the template' }];
      const p = R.clean.byPose[key];
      return [key, { value: p.own.median, note: `median own distance ${dist(p.own.median)}, 95th percentile ${dist(p.own.p95)}, matched ${pct(p.matched)}` }];
   })), { label: 'Median own distance of the clean faces for each head pose', caption: 'median distance from the frontal template, clean faces', max: T }) : '';

   const sizeLines = R.extrapolation.filter((e) => e.threshold >= 0.45).map((e) => ({
      name: `threshold ${e.threshold.toFixed(2)}`,
      dashed: false,
      values: CHART_SIZES.map((size) => ({ size, value: e.fmr > 0 ? 1 - (1 - e.fmr) ** size : null })),
   }));
   const sizeChart = figures.gallerySizeChart(sizeLines, { label: 'Probability of one false match or more in one search, for each gallery size and threshold' });

   const outcomeChart = figures.outcomeBars([
      { name: 'clean faces', share: c060.outcomeShare },
      ...ghostyles.map((g) => ({ name: g.name, share: g.thresholds[0].outcomeShare })),
   ], { label: `Result of the search at the match threshold ${T.toFixed(2)}, clean and with each Ghostyle` });

   const histGhost = figures.distanceHistogram([
      { name: 'clean', colour: COLOURS.own, bins: R.clean.histogram.own },
      ...ghostyles.map((g, k) => ({ name: g.name, colour: colourOf(k), bins: g.histogram.own })),
   ], R.histogramSpec, { label: 'Histogram of the own distance, clean and with each Ghostyle', threshold: T });

   const mapIndex = ghostyles.indexOf(strongest);
   const mapIdentities = R.map.clean.map((poses) => ({ front: poses[poseKeys[0]], poses: poseKeys.slice(1).map((k) => poses[k]) }));
   const arrows = [];
   R.map.ghostyles[strongest.id].slice(0, 12).forEach((poses, i) => {
      for (const key of poseKeys.slice(1)) if (poses[key] && R.map.clean[i][key]) arrows.push({ from: R.map.clean[i][key], to: poses[key] });
   });
   const mapChart = figures.descriptorMap(mapIdentities, arrows, { label: 'Map of the descriptors on two axes', arrowColour: colourOf(mapIndex), arrowName: `${strongest.name}: 12 identities, clean → painted` });

   // ---- tables
   const poseTable = table('Head poses: target and measured angle, in degrees', ['Pose', 'Target yaw', 'Measured yaw', 'Target pitch', 'Measured pitch', 'Median own distance', 'Matched at 0.60'],
      R.poses.map((p) => [p.key, p.targetYaw, p.measuredYaw, p.targetPitch, p.measuredPitch, p.key === poseKeys[0] ? 'template' : dist(R.clean.byPose[p.key].own.median), p.key === poseKeys[0] ? 'template' : pct(R.clean.byPose[p.key].matched)]));

   const fmrTable = table('Clean faces: false matches for each threshold, and the effect of the gallery size', ['Threshold', 'False matches', 'False match rate', 'Gallery of 100', 'Gallery of 1,000'],
      R.extrapolation.map((e) => {
         const t = R.clean.thresholds.find((x) => x.threshold === e.threshold);
         const cell = (size) => (e.fmr > 0 ? pct(e.fpir[size]) : `below ${pct(1 - (1 - e.fmrUpperIfZero) ** size)}`);
         return [e.threshold.toFixed(2), `${int(t.falseMatches)} of ${int(t.comparisons)}`, e.fmr > 0 ? rate(e.fmr) : `0, thus below ${rate(e.fmrUpperIfZero)}`, cell(100), cell(1000)];
      }));

   const outcomeTable = table(`Result of the search at the match threshold ${T.toFixed(2)}`, ['Probes', 'Correct person', 'Wrong person', 'No match', 'No face found', 'Median own distance'],
      [['clean faces', R.clean], ...ghostyles.map((g) => [esc(g.name), g])].map(([name, s]) => {
         const o = s.thresholds[0].outcomeShare;
         return [name, pct(o.correct), pct(o.wrongPerson), pct(o.noMatch), pct(o.noFace), dist(s.own.median)];
      }));

   const whereTable = table('Median change of the distance when a Ghostyle is on the face, against the clean image of the same identity and pose', ['Ghostyle', 'Pairs', 'Own distance', 'Nearest other person', 'All other persons', 'Probes that moved nearer to another person'],
      ghostyles.map((g) => [esc(g.name), int(g.paired.n), signed(g.paired.shiftOwn.median), signed(g.paired.shiftNearestOther.median), signed(g.paired.shiftMeanOther.median), pct(g.paired.movedNearerToAnother)]));

   const rankTable = table('Rank of the true identity in the gallery. The threshold is not used', ['Probes', 'True identity is the nearest', 'Other persons that are nearer, mean share', 'Gallery where one other person is nearer'],
      [['clean faces', R.clean], ...ghostyles.map((g) => [esc(g.name), g])].map(([name, s]) => [name, pct(s.rank1), rate(s.meanShareNearer), s.displacingGallery ? `about ${int(s.displacingGallery)}` : `more than ${int(R.counts.enrolled - 1)}`]));

   const wearersTable = table(`Two different persons with the same Ghostyle, at the threshold ${T.toFixed(2)}`, ['Pair', 'Comparisons', 'False matches', 'False match rate', 'Median distance'],
      [['both clean', int(c060.comparisons), int(c060.falseMatches), rate(c060.fmr), dist(R.clean.other.median)],
         ...wearerRows.map(({ g, t }) => [`both with ${esc(g.name)}`, int(t.comparisons), int(t.falseMatches), rate(t.fmr), dist(g.wearers.other.median)])]);

   const operatorTable = table('The choice of the operator: each threshold gives a share of missed persons and a share of searches with a false match', ['Threshold', 'Searches with a false match', 'Missed: clean', ...ghostyles.map((g) => `Missed: ${esc(g.name)}`)],
      R.clean.thresholds.map((t, k) => [t.threshold.toFixed(2), pct(t.probesWithFalseMatch), pct(t.missRate), ...ghostyles.map((g) => pct(g.thresholds[k].missRate))]));

   // ---- faces
   const poseOrder = hasGrid ? ['up-left', 'up', 'up-right', 'left', 'front', 'right', 'down-left', 'down', 'down-right'] : poseKeys;
   const poseFaces = `<ul class="fp-faces fp-faces--poses">${poseOrder.map((key) => face(`${datasetUrl}/${first.images[key]}`, key, synthetic, `${synthetic ? 'Generated face' : 'Face'} ${first.id}, pose ${key}`)).join('')}</ul>`;
   const sampleFaces = `<ul class="fp-faces fp-faces--wide">${dataset.identities.slice(0, 12).map((identity) => face(`${datasetUrl}/${identity.images[poseKeys[0]]}`, identity.id, synthetic, `${synthetic ? 'Generated face' : 'Face'} ${identity.id}, frontal`)).join('')}</ul>`;
   const shown = (R.compositesFor || []).includes(first.id);
   const ghostFaces = shown ? `<ul class="fp-faces fp-faces--row">${[face(`${datasetUrl}/${first.images[poseKeys[0]]}`, 'clean', synthetic, `Face ${first.id}, clean`), ...ghostyles.map((g) => face(`${datasetUrl}/composites/${g.id}/${first.id}/${poseKeys[0]}.jpg`, g.name, synthetic, `Face ${first.id} with the Ghostyle ${g.name}`))].join('')}</ul>` : '';
   const generator = dataset.generator || {};

   const syntheticNote = synthetic
      ? `<p><strong>Version ${esc(version)} uses generated faces, not real persons. Read each number as a test of the method.</strong> The generated faces are more alike than real faces: see <a href="#assumptions">Assumptions</a>. The next version replaces them with the faces of persons who give consent.</p>`
      : '<p><strong>Each number is true for this face set, this model and these Ghostyles.</strong></p>';

   const body = `
            <span class="content-page__kicker">research · version ${esc(version)}</span>
            <h1>${esc(title)}</h1>
            <p class="content-page__lead">
              This page gives the method and the first results of one experiment. The experiment measures the distance between the faces of different persons for the face-recognition model of the lab. Then it measures what a <a href="/docs/glossary/#ghostyle">Ghostyle</a>, a makeup pattern in a JavaScript file, changes when a face is searched in a gallery of many persons.
            </p>
            <div class="fp-status">
              ${syntheticNote}
              <p>${int(R.counts.identities)} identities, ${R.counts.posesPerIdentity} images for each identity, ${ghostyles.length} Ghostyles. Measured on ${esc(R.date)} with <code>${esc(R.measuredWith)}</code>.</p>
            </div>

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
              <h2>The short answer of version ${esc(version)}</h2>
              <ol>
                <li>Two different clean faces are a false match in ${rate(c060.fmr)} of the comparisons at the threshold of ${T.toFixed(2)}.${synthetic ? ' This rate is for generated faces. It is too large for real faces.' : ''}</li>
                <li>A head turn alone moves a clean face by a median distance of ${dist(R.clean.own.median)} from its frontal template.${synthetic ? ' A part of this distance comes from the generator, not from the head turn.' : ''}</li>
                <li>A Ghostyle changes the own distance by ${range(ownShifts, signed)} and the distance to the other persons by ${range(otherShifts, signed)}. The result of the search is no match or no face for ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.noMatch + g.thresholds[0].outcomeShare.noFace), pct)} of the painted probes, and a wrong person for ${range(ghostyles.map((g) => g.thresholds[0].outcomeShare.wrongPerson), pct)}.</li>
                <li>Two different persons with the same Ghostyle are a false match in ${range(wearerRows.map(({ t }) => t.fmr), rate)} of the comparisons.</li>
              </ol>
              <p>The details and the limits are in <a href="#results">Results</a> and <a href="#assumptions">Assumptions</a>.</p>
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
                <li style="--fp-key:${COLOURS.noFace}"><strong>No face found</strong>: the detector finds no face, thus there is no descriptor.</li>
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
              <p>The script paints each Ghostyle on each image with the renderer of the Ghostyle Player, on the MediaPipe mesh of the face. Then it measures the painted image in the same way. The paint is digital: no person has real makeup.</p>
              ${ghostFaces ? `<figure class="fp-panel">${ghostFaces}<figcaption>Identity ${esc(first.id)}, clean and with each Ghostyle.</figcaption></figure>` : ''}
              <ul>${ghostyles.map((g) => `<li><strong>${esc(g.name)}</strong>: <code>${esc(g.file)}</code></li>`).join('')}</ul>
              <p>The Ghostyle Fuzzer found these Ghostyles on the video of one person. This experiment puts them on other faces with no change.</p>

              <h3>4. The search</h3>
              <p>The gallery has the ${int(R.counts.enrolled)} templates. Each of the ${int(R.counts.cleanProbes)} clean probes and each painted probe is compared with all the templates: one own distance and ${int(R.counts.enrolled - 1)} other distances for each probe. The clean probes give ${int(R.counts.otherComparisons)} other distances.</p>
            </section>

            <section id="results">
              <h2>Results</h2>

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
              <p>The limits of all the results of the lab are in <a href="/docs/understand/#limits">Why a result is not a guarantee</a>.</p>
            </section>

            <section id="repeat">
              <h2>Do the experiment again</h2>
              <p>The images, the measurements and the results are not in the site repository. They are in the backend repository, <code>gstmxx-backend</code>. With the two repositories in one folder, the path from the site repository is <code>${esc(datasetPath)}/</code>. The backend gives the images to this page. The scripts are in <code>scripts-dev/false-positives.cjs</code> and <code>scripts-dev/false-positives/</code> of the site repository.</p>
              <pre><code>node scripts-dev/false-positives.cjs measure --dataset ${esc(datasetPath)}
node scripts-dev/false-positives.cjs analyse --dataset ${esc(datasetPath)}
node scripts-dev/false-positives.cjs page    --dataset ${esc(datasetPath)}</code></pre>
              <p>To use other faces, make a folder with the images and a <code>dataset.json</code> file. <code>tutorials/face-sets.md</code> in the backend repository gives the format and the rules for the images of real persons.</p>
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
    <title>${esc(title)} — Ghostmaxxing</title>
    <meta name="description" content="${esc(description)}" />
    <!-- Version 0.1 is not in the menu and not in the sitemap. Remove this line when the page is public. -->
    <meta name="robots" content="noindex" />
    <link rel="canonical" href="${SITE}/research-false-positives.html" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="theme-color" content="#14100c" />
    <link rel="icon" type="image/svg+xml" href="/images/logo/mark-favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="/images/logo/favicon-32.png" />
    <link rel="apple-touch-icon" href="/images/logo/favicon-180.png" />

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
