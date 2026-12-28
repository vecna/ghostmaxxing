#!/usr/bin/env node
/**
 * Local fuzzer web service: a web page around scripts-dev/ghostyle-fuzz.cjs.
 *
 *   npm run localfuzzer            → http://127.0.0.1:11111
 *
 * Upload a video, select the experiments in the table of recipes and models,
 * and the job runs in a queue, one at a time: atlas, one trial run for each
 * experiment, a report after each one and at the end. The page
 * shows progress, an estimate of the time left, the log, the results and the
 * Ghostyles to download. Everything lives under the data directory. Two
 * things can leave the machine, each one only after an explicit choice of the
 * participant on the page of a completed job: the anonymous results package
 * (numbers, no face), and a face set for the research on false positives (up
 * to 9 pictures of the face, kept private by the backend).
 *
 * Environment:
 *   LOCALFUZZER_PORT           default 11111
 *   LOCALFUZZER_HOST           default 127.0.0.1 (the Docker image sets 0.0.0.0 and is
 *                              published on 127.0.0.1 only, see Dockerfile)
 *   LOCALFUZZER_DATA           default scratch/localfuzzer (the image uses /data)
 *   LOCALFUZZER_MAX_UPLOAD_MB  default 4096
 *   LOCALFUZZER_ALLOWED_HOSTS  extra Host header names accepted, comma-separated
 *                              (default: localhost, 127.0.0.1, [::1])
 *   RECOGNITION_MODELS_DIR     where the page puts the model files that it downloads
 *                              (default: scripts-dev/recognition-models/assets; the image
 *                              uses /data/models)
 *   LOCALFUZZER_FEEDBACK_URL   anonymous beta intake endpoint
 *                              (default: https://ghostmaxxing.vecna.eu/api/fuzzer-results)
 *   LOCALFUZZER_FACE_SETS_URL  intake of the face sets for research
 *                              (default: /api/face-sets on the host of LOCALFUZZER_FEEDBACK_URL)
 *
 * No dependency beyond Node, ffmpeg/ffprobe, zip (optional; tar.gz otherwise)
 * and what ghostyle-fuzz.cjs itself needs. Documentation:
 * docs-src/en/maintain-ghostyle-fuzzer.body.html.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { spawn, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const lf = require('./jobs-core.cjs');
const feedbackCore = require('./feedback-core.cjs');
const faceSetCore = require('./face-set-core.cjs');
const { RECIPES_DIR, formerRecipes, readRecipe } = require('../ghostyle-fuzz/former-recipes.cjs');
const { createModelFiles } = require('./model-files.cjs');

const { version: VERSION } = require('../../package.json');
const ROOT = path.resolve(__dirname, '..', '..');
const FUZZ_CLI = path.join(ROOT, 'scripts-dev', 'ghostyle-fuzz.cjs');
const PUBLIC_DIR = path.join(__dirname, 'public');
const rebuilding = new Set();
const reportActions = require('../extract-i18n-pot.cjs').englishMessages('fuzzer_action_');
/** The files of the site that the page uses, at the same paths as on the site. Fonts, tokens, bar and mark: nothing more. */
const SHARED_FILES = /^\/(?:styles\/(?:tokens|tool-bar)\.css|styles\/vendor\/(?:[a-z-]+\.css|fonts\/[a-z0-9-]+\.woff2)|images\/logo\/mark-small-(?:ondark|onlight)\.svg)$/;
const PORT = Number(process.env.LOCALFUZZER_PORT || 11111);
const HOST = process.env.LOCALFUZZER_HOST || '127.0.0.1';
const DATA = path.resolve(process.env.LOCALFUZZER_DATA || path.join(ROOT, 'scratch', 'localfuzzer'));
const JOBS_DIR = path.join(DATA, 'jobs');
const UPLOADS_DIR = path.join(DATA, 'uploads');
const COMPARE_DIR = path.join(DATA, 'compare');
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const MAX_UPLOAD = Number(process.env.LOCALFUZZER_MAX_UPLOAD_MB || 4096) * 1024 * 1024;
const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', ...(process.env.LOCALFUZZER_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)]);
const STOP_GRACE_MS = 100000; // SIGINT lets the fuzzer finish its trial and materialise the top
const FEEDBACK_URL = process.env.LOCALFUZZER_FEEDBACK_URL || 'https://ghostmaxxing.vecna.eu/api/fuzzer-results';
const feedbackEndpoint = new URL(FEEDBACK_URL);
if (!['http:', 'https:'].includes(feedbackEndpoint.protocol)) throw new Error('LOCALFUZZER_FEEDBACK_URL must use HTTP(S)');
const FACE_SETS_URL = (process.env.LOCALFUZZER_FACE_SETS_URL || new URL('/api/face-sets', feedbackEndpoint).href).replace(/\/+$/, '');
if (!['http:', 'https:'].includes(new URL(FACE_SETS_URL).protocol)) throw new Error('LOCALFUZZER_FACE_SETS_URL must use HTTP(S)');
const HAS_FFMPEG = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

let fuzzCore = null; // fuzz-core.mjs, loaded at start
let modelFiles = null; // model-files.cjs, made at start
let toolVersion = '?';
const HAS_ZIP = spawnSync('zip', ['-v'], { stdio: 'ignore' }).status === 0;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function log(message) { process.stdout.write(`[localfuzzer ${new Date().toISOString()}] ${message}\n`); }

function writeJsonAtomic(file, value) {
   const tmp = `${file}.${process.pid}.tmp`;
   fs.writeFileSync(tmp, `${JSON.stringify(value, null, 1)}\n`);
   fs.renameSync(tmp, file);
}

function readJson(file, fallback = null) {
   try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function slug(text, max = 40) {
   return String(text || '').normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max) || 'video';
}

function newJobId() {
   const d = new Date();
   const p = (n) => String(n).padStart(2, '0');
   return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${crypto.randomBytes(2).toString('hex')}`;
}

function bundledRecipes() {
   const out = {};
   for (const f of fs.readdirSync(RECIPES_DIR).filter((x) => x.endsWith('.json')).sort()) {
      const json = readJson(path.join(RECIPES_DIR, f));
      if (json) out[f] = json;
   }
   return out;
}

/** The default of the person, with each row of the table. */
function savedSettings() {
   const saved = readJson(SETTINGS_FILE);
   return saved && saved.plan ? { ...saved, plan: lf.tablePlan(saved.plan) } : saved;
}

function planContext() {
   return { recipes: { ...formerRecipes(), ...bundledRecipes() }, parseColour: fuzzCore.parseCssColour, normaliseRecipe: fuzzCore.normaliseRecipe, recipeWithOptions: fuzzCore.recipeWithOptions };
}

/** The recipe of a row, with the options of the row. The row of an old job can have a former recipe. */
function effectiveCellRecipe(cell) {
   const recipeJson = fuzzCore.recipeWithOptions(typeof cell.recipe === 'string' ? readRecipe(path.join(RECIPES_DIR, cell.recipe)) : cell.recipe, cell);
   const overrides = {};
   if (cell.color) overrides.color = cell.color;
   if (cell.noOverlap) overrides.overlap = false;
   if (cell.zones) overrides.zones = cell.zones;
   if (cell.paired) overrides.pairedSeeds = true;
   for (const key of Object.keys(overrides)) if (recipeJson[key] !== undefined && recipeJson[key] !== null) delete overrides[key];
   return fuzzCore.normaliseRecipe({ ...recipeJson, ...overrides });
}

function probeVideo(file) {
   const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,avg_frame_rate,codec_name:format=duration,format_name', '-of', 'json', file], { encoding: 'utf8', timeout: 60000 });
   if (r.status !== 0) return { error: String(r.stderr || r.error || 'ffprobe failed').trim().slice(0, 300) };
   try {
      const json = JSON.parse(r.stdout);
      const s = json.streams && json.streams[0];
      if (!s) return { error: 'no video stream in this file' };
      const [a, b] = String(s.avg_frame_rate || '0/1').split('/').map(Number);
      return { width: s.width, height: s.height, codec: s.codec_name, fps: b ? Math.round((a / b) * 100) / 100 : null, duration: Number(json.format && json.format.duration) || null, container: json.format && json.format.format_name };
   } catch (error) { return { error: `ffprobe output unreadable: ${error.message}` }; }
}

function machineWarnings() {
   const warnings = [];
   try {
      const shm = fs.statfsSync('/dev/shm');
      const bytes = shm.bsize * shm.blocks;
      if (process.platform === 'linux' && bytes < 512 * 1024 * 1024) warnings.push(`/dev/shm is only ${Math.round(bytes / 1048576)} MB: Chromium may crash. Start the container with --shm-size=1g.`);
   } catch { /* not Linux */ }
   try {
      const st = fs.statfsSync(DATA);
      const free = st.bavail * st.bsize;
      if (free < 2 * 1024 ** 3) warnings.push(`Only ${(free / 1024 ** 3).toFixed(1)} GB free in the data folder; a Standard job writes about 50-300 MB.`);
   } catch { /* ignore */ }
   if (process.arch === 'x64' && fs.existsSync('/proc/sys/fs/binfmt_misc/rosetta')) warnings.push('This looks like an amd64 image emulated on Apple Silicon; pull the arm64 image for full speed.');
   if (!HAS_ZIP) warnings.push('zip is not installed: downloads come as .tar.gz.');
   return warnings;
}

// ---------------------------------------------------------------------------
// Jobs on disk
// ---------------------------------------------------------------------------

const jobs = new Map(); // id -> job (the content of job.json)
const jobDir = (id) => path.join(JOBS_DIR, id);
const jobFile = (id) => path.join(jobDir(id), 'job.json');
const jobLog = (id) => path.join(jobDir(id), 'job.log');
const atlasJson = (job) => path.join(jobDir(job.id), job.atlasDirName, 'pose-atlas.json');
const summaryFile = (id) => path.join(jobDir(id), 'summary.json');

function saveJob(job) { writeJsonAtomic(jobFile(job.id), job); }

function appendLog(id, text) { fs.appendFileSync(jobLog(id), text.endsWith('\n') ? text : `${text}\n`); }

function loadJobs() {
   for (const id of fs.existsSync(JOBS_DIR) ? fs.readdirSync(JOBS_DIR) : []) {
      const job = readJson(jobFile(id));
      if (!job) continue;
      if (job.status === 'running') {
         // The container (or the server) stopped in the middle of the job: resume it.
         job.status = 'queued';
         job.interrupted = (job.interrupted || 0) + 1;
         appendLog(id, `\n=== ${new Date().toISOString()} interrupted by a restart; queued to resume ===`);
         saveJob(job);
      }
      jobs.set(id, job);
   }
}

function recipePathFor(job, cell, index) {
   return typeof cell.recipe === 'string' ? path.join(RECIPES_DIR, cell.recipe) : path.join(jobDir(job.id), 'recipes', `${index + 1}-${slug(cell.name)}.json`);
}

function createJob({ label, plan, video, probe, reuseAtlasFrom }) {
   const id = newJobId();
   const dir = jobDir(id);
   fs.mkdirSync(path.join(dir, 'video'), { recursive: true });
   const name = slug(path.basename(video.name, path.extname(video.name)), 60) + (path.extname(video.name).toLowerCase() || '.mp4');
   const videoPath = path.join(dir, 'video', name);
   if (video.moveFrom) fs.renameSync(video.moveFrom, videoPath);
   else fs.copyFileSync(video.copyFrom, videoPath);
   const atlasDirName = `${slug(label || name, 30)}_${id.slice(-4)}`;
   const job = {
      id, label: label || path.basename(video.name, path.extname(video.name)), createdAt: new Date().toISOString(), status: 'queued',
      video: { name, original: video.name, size: fs.statSync(videoPath).size, probe },
      plan, atlasDirName, stepIndex: 0, progress: {}, interrupted: 0, error: null,
      geometryVersion: fuzzCore.BAND_GEOMETRY_VERSION,
   };
   plan.cells.forEach((cell, i) => {
      if (typeof cell.recipe !== 'string') {
         fs.mkdirSync(path.join(dir, 'recipes'), { recursive: true });
         fs.writeFileSync(recipePathFor(job, cell, i), `${JSON.stringify(cell.recipe, null, 2)}\n`);
      }
   });
   job.steps = lf.buildSteps(plan, {
      video: videoPath, atlasDir: path.join(dir, atlasDirName), summaryJson: summaryFile(id),
      recipePath: (cell, i) => recipePathFor(job, cell, i),
   }).map((s) => ({ ...s, status: 'pending' }));
   // Same video and same atlas settings as an earlier job: copy its atlas (not its trials) and skip the step.
   if (reuseAtlasFrom) {
      const src = path.join(jobDir(reuseAtlasFrom.id), reuseAtlasFrom.atlasDirName);
      const dst = path.join(dir, atlasDirName);
      fs.mkdirSync(path.join(dst, 'frames'), { recursive: true });
      for (const f of ['pose-atlas.json', 'anchor.png', 'skin-mask.jpg']) if (fs.existsSync(path.join(src, f))) fs.copyFileSync(path.join(src, f), path.join(dst, f));
      for (const f of fs.readdirSync(path.join(src, 'frames'))) fs.copyFileSync(path.join(src, 'frames', f), path.join(dst, 'frames', f));
      job.steps[0].status = 'done';
      job.steps[0].note = `reused from job ${reuseAtlasFrom.id}`;
      job.stepIndex = 1;
      job.progress.imprints = (readJson(path.join(dst, 'pose-atlas.json')) || { imprints: [] }).imprints.length;
   }
   fs.writeFileSync(jobLog(id), `=== ${job.createdAt} job ${id}: ${job.label} (${job.video.original}), preset ${plan.preset} ===\n${job.steps[0].note ? `atlas ${job.steps[0].note}\n` : ''}`);
   saveJob(job);
   jobs.set(id, job);
   return job;
}

/**
 * How many trials of an experiment are already in the log of its model (a
 * prefix of the seed range): trials.ndjson for face-api, models.ndjson for the
 * other models. A step from before the table has no model: it is of face-api.
 */
function trialsAlreadyDone(job, { cell: cellIndex, model = lf.SEARCH_MODEL }) {
   const cell = job.plan.cells[cellIndex];
   const search = model === lf.SEARCH_MODEL;
   const ndjson = path.join(jobDir(job.id), job.atlasDirName, search ? 'trials.ndjson' : 'models.ndjson');
   if (!fs.existsSync(ndjson)) return 0;
   const recipeId = fuzzCore.trialRecipeId(effectiveCellRecipe(cell), job.geometryVersion);
   const seeds = new Set();
   for (const line of fs.readFileSync(ndjson, 'utf8').split('\n')) {
      if (!line.includes(recipeId)) continue;
      try {
         const d = JSON.parse(line);
         if (search ? d.type === 'trial' && d.recipeId === recipeId : d.type === 'pattern' && d.engine === model && d.pattern.recipeId === recipeId) seeds.add(search ? d.seed : d.pattern.seed);
      } catch { /* partial last line */ }
   }
   let done = 0;
   while (done < cell.trials && seeds.has((cell.seed + done) >>> 0)) done += 1;
   return done;
}

/** What the latest jobs measured on this computer, with the same choice of processor or GPU: seconds for one pose, by model, and the speed of the atlas. */
function knownSpeeds(gpu) {
   const speeds = {};
   for (const job of [...jobs.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      if (Boolean(job.plan.gpu) !== Boolean(gpu)) continue;
      Object.assign(speeds, lf.measuredSpeeds(job.progress || {}));
      const [atlas] = job.steps;
      if (atlas.startedAt && atlas.endedAt && atlas.status === 'done') {
         speeds.atlas = (Date.parse(atlas.endedAt) - Date.parse(atlas.startedAt)) / 1000 / lf.atlasSeconds(job.plan, (job.video.probe && job.video.probe.duration) || 30, { imprints: job.progress.imprints });
      }
   }
   return speeds;
}

function jobEta(job) {
   if (['done', 'failed', 'cancelled'].includes(job.status)) return 0;
   return lf.estimateRemaining(job.plan, { stepIndex: job.stepIndex, progress: job.progress }, (job.video.probe && job.video.probe.duration) || undefined, knownSpeeds(job.plan.gpu));
}

function jobPercent(job) {
   if (job.status === 'done') return 100;
   const total = lf.estimateRemaining(job.plan, { stepIndex: 0, progress: { imprints: job.progress.imprints, evals: job.progress.evals, seconds: job.progress.seconds, trialsSeen: job.progress.trialsSeen, costShare: job.progress.costShare, models: job.progress.models } }, (job.video.probe && job.video.probe.duration) || undefined, knownSpeeds(job.plan.gpu));
   return Math.max(0, Math.min(99, Math.round(100 * (1 - jobEta(job) / total))));
}

/** Read a bounded prefix on detail requests. A rebuild leaves summary.json unchanged. */
function reportVersions(file) {
   let fd;
   try {
      fd = fs.openSync(file, 'r');
      const head = Buffer.allocUnsafe(65536);
      const size = fs.readSync(fd, head, 0, head.length, 0);
      return lf.reportVersions(head.toString('utf8', 0, size), VERSION);
   } catch {
      return { reportVersion: null, reportUpdateVersion: null };
   } finally {
      if (fd !== undefined) fs.closeSync(fd);
   }
}

function publicJob(job, { full = false } = {}) {
   const summary = readJson(summaryFile(job.id));
   const report = path.join(jobDir(job.id), job.atlasDirName, 'report.html');
   const queue = [...jobs.values()].filter((j) => j.status === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
   const position = job.status === 'queued' ? queue.indexOf(job) + 1 : null;
   const ahead = [...jobs.values()].filter((j) => j.status === 'running' || (j.status === 'queued' && queue.indexOf(j) < queue.indexOf(job)));
   const out = {
      id: job.id, label: job.label, createdAt: job.createdAt, startedAt: job.startedAt || null, finishedAt: job.finishedAt || null,
      status: job.status, error: job.error, interrupted: job.interrupted, preset: job.plan.preset,
      video: job.video, imprints: job.progress.imprints || null, atlasDirName: job.atlasDirName,
      stepIndex: job.stepIndex, steps: job.steps.map(({ id, kind, title, status, note, startedAt, endedAt }) => ({ id, kind, title, status, note, startedAt, endedAt })),
      current: job.progress.current || null, percent: jobPercent(job), etaSeconds: jobEta(job),
      startsInSeconds: position ? ahead.reduce((s, j) => s + jobEta(j), 0) : null, queuePosition: position,
      secondsPerEval: job.progress.evals >= 30 ? Math.round(1000 * job.progress.seconds / job.progress.evals) / 1000 : null,
      models: [...new Set(lf.experimentsOf(job.plan).map((e) => e.model))],
      headline: summary && summary.materialised && summary.materialised[0] ? { seed: summary.materialised[0].seed, recipeId: summary.materialised[0].recipeId, scores: summary.materialised[0].scores, coverage: summary.materialised[0].coverage } : null,
      headlines: ((summary && summary.models) || []).flatMap(({ engine, materialised: [best] }) => (best ? [{ engine, seed: best.seed, recipeId: best.recipeId, scores: best.scores, coverage: best.coverage }] : [])),
      hasReport: fs.existsSync(report),
   };
   if (full) {
      if (out.hasReport) Object.assign(out, reportVersions(report));
      out.plan = job.plan;
      out.table = lf.tablePlan(job.plan);
      out.summary = summary;
      out.commands = job.steps.map((s) => lf.commandLine(s.args.map((a) => (a.startsWith(DATA) ? `$DATA${a.slice(DATA.length)}` : a.startsWith(ROOT) ? path.relative(ROOT, a) : a))));
   }
   return out;
}

function feedbackPayload(job, body = {}) {
   if (job.status !== 'done') throw new Error('the job is not complete');
   if (body.includeAggregates !== true) throw new Error('select trial counts and aggregate scores');
   const summary = readJson(summaryFile(job.id));
   if (!summary) throw new Error('the job has no result summary yet');
   // The package has the numbers of face-api: the backend does not know the other models.
   const shared = lf.experimentsOf(job.plan).filter(({ model, cell }) => model === lf.SEARCH_MODEL && job.plan.cells[cell].recipe !== lf.CATALOG_RECIPE).map((e) => job.plan.cells[e.cell]);
   if (!shared.length) throw new Error('this job has no result of face-api: the package has only these');
   const recipes = shared.map((cell) => {
      const definition = effectiveCellRecipe(cell);
      const recipeId = fuzzCore.trialRecipeId(definition, job.geometryVersion ?? 1);
      const row = summary.recipes.find((item) => item.recipeId === recipeId);
      if (!row) throw new Error(`no summary row for recipe ${recipeId}`);
      return {
         definition,
         row,
         plan: { seed: cell.seed, plannedTrials: cell.trials, prune: cell.prune, pruneSubset: cell.pruneSubset, pruneMargin: cell.pruneMargin },
      };
   });
   const selectedGhostyles = body.includeGhostyles === true
      ? (summary.materialised || []).filter((item) => item.scores?.escapeRate > 0.8)
         .sort((a, b) => b.scores.escapeRate - a.scores.escapeRate).slice(0, 5)
      : [];
   return feedbackCore.buildFeedbackPayload({
      version: VERSION,
      runtime: { platform: process.platform, arch: process.arch, node: process.version, backend: job.plan.gpu ? 'webgl' : 'swiftshader' },
      job,
      summary,
      recipes,
      selectedGhostyles,
   });
}

async function submitFeedback(payload) {
   const controller = new AbortController();
   const timer = setTimeout(() => controller.abort(), 30000);
   try {
      const response = await fetch(FEEDBACK_URL, {
         method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `feedback endpoint returned HTTP ${response.status}`);
      if (!data.ok || typeof data.submissionId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.submissionId)) {
         throw new Error('the research endpoint did not return a public submission ID');
      }
      return { submissionId: data.submissionId };
   } finally { clearTimeout(timer); }
}

// ---------------------------------------------------------------------------
// Face set for the research on false positives (the second invitation)
// ---------------------------------------------------------------------------
//
// Files in <job>/face-set/: frame-NN.jpg (the cut pictures), frames.json (their
// list) and receipt.json (the answer of the backend, with the delete token).
// The delete token stays in this process and in receipt.json: the page gets it
// only when the participant asks to save the receipt.

const localError = (message, status = 409) => Object.assign(new Error(message), { status });
const faceSetDir = (job) => path.join(jobDir(job.id), 'face-set');
const faceSetReceiptFile = (job) => path.join(faceSetDir(job), 'receipt.json');
const readFaceSetReceipt = (job) => readJson(faceSetReceiptFile(job));

function writeFaceSetReceipt(job, receipt) {
   fs.mkdirSync(faceSetDir(job), { recursive: true });
   writeJsonAtomic(faceSetReceiptFile(job), receipt);
   try { fs.chmodSync(faceSetReceiptFile(job), 0o600); } catch { /* a file system without modes */ }
}

/** The prepared pictures of a job, without the cut geometry. */
function preparedFaceSet(job) {
   const list = readJson(path.join(faceSetDir(job), 'frames.json'));
   if (!list || !Array.isArray(list.frames)) return null;
   const frames = list.frames.filter((frame) => faceSetCore.FRAME_FILE.test(frame.file) && fs.existsSync(path.join(faceSetDir(job), frame.file)));
   return frames.some((frame) => frame.anchor) ? frames : null;
}

/** Cut the pictures of the face set from the frames of the atlas. Nothing leaves the machine here. */
function prepareFaceSet(job) {
   if (!HAS_FFMPEG) throw localError('ffmpeg is not on PATH: the pictures cannot be cut');
   const atlas = readJson(atlasJson(job));
   if (!atlas) throw localError('the job has no pose atlas yet');
   const selected = faceSetCore.selectFrames(atlas);
   if (!selected.length) throw localError('the frontal picture of this video is too small for a face set');
   const dir = faceSetDir(job);
   fs.mkdirSync(dir, { recursive: true });
   for (const old of fs.readdirSync(dir)) if (faceSetCore.FRAME_FILE.test(old) || old === 'frames.json') fs.rmSync(path.join(dir, old), { force: true });
   const frames = [];
   for (const frame of selected) {
      const source = inside(path.join(jobDir(job.id), job.atlasDirName), frame.framePath);
      const target = path.join(dir, frame.file);
      let size = Infinity;
      for (const quality of [3, 6, 12]) {
         const r = source ? spawnSync('ffmpeg', faceSetCore.ffmpegArgs(source, frame.plan, target, quality), { encoding: 'utf8', timeout: 60000 }) : { status: 1, stderr: 'frame outside the atlas' };
         if (r.status !== 0) { fs.rmSync(target, { force: true }); size = Infinity; log(`face set of ${job.id}: ffmpeg failed on ${frame.framePath}: ${String(r.stderr || r.error || '').trim().slice(0, 200)}`); break; }
         size = fs.statSync(target).size;
         if (size <= faceSetCore.MAX_BYTES) break;
      }
      if (size > faceSetCore.MAX_BYTES) {
         fs.rmSync(target, { force: true });
         if (frame.anchor) throw localError('the frontal picture could not be cut', 500);
         continue;
      }
      frames.push({ file: frame.file, yaw: frame.yaw, pitch: frame.pitch, roll: frame.roll, anchor: frame.anchor, side: frame.plan.output, bytes: size });
   }
   writeJsonAtomic(path.join(dir, 'frames.json'), { preparedAt: new Date().toISOString(), frames });
   return frames;
}

function faceSetState(job) {
   const frames = preparedFaceSet(job);
   return {
      available: fs.existsSync(atlasJson(job)) && HAS_FFMPEG,
      reason: HAS_FFMPEG ? null : 'ffmpeg is not installed on this machine',
      frames: frames ? frames.map((frame) => ({ ...frame, url: `/jobs/${job.id}/files/face-set/${frame.file}` })) : null,
      receipt: faceSetCore.publicReceipt(readFaceSetReceipt(job)),
      maxFrames: faceSetCore.MAX_FRAMES,
   };
}

async function researchFetch(url, options = {}) {
   const controller = new AbortController();
   const timer = setTimeout(() => controller.abort(), options.timeoutMs || 30000);
   try {
      const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'error' });
      const data = await response.json().catch(() => ({}));
      return { status: response.status, ok: response.ok, data };
   } catch (error) {
      throw new Error(`the research server did not answer (${error.name === 'AbortError' ? 'timeout' : error.cause && error.cause.code ? error.cause.code : error.message})`);
   } finally { clearTimeout(timer); }
}

/** The consent text is the text of the backend, read at the moment the page shows it. */
async function fetchFaceSetConsent() {
   const { ok, status, data } = await researchFetch(`${FACE_SETS_URL}/consent`, { timeoutMs: 15000 });
   if (!ok) throw new Error(status === 404 ? 'the consent endpoint was not found on the configured research server (HTTP 404)' : `the research server answered HTTP ${status}`);
   return faceSetCore.readConsent(data);
}

async function sendFaceSet(job, body) {
   if (body.consent !== true || body.consentVersion !== faceSetCore.CONSENT_VERSION) throw Object.assign(new Error('explicit consent is required to send the pictures'), { status: 400 });
   if (faceSetCore.isLive(readFaceSetReceipt(job))) throw Object.assign(new Error('the pictures of this job are already on the research server. Delete them there before you send again'), { status: 409 });
   const prepared = preparedFaceSet(job);
   if (!prepared) throw Object.assign(new Error('look at the pictures before you send them'), { status: 400 });
   const wanted = new Set(Array.isArray(body.files) ? body.files.map(String) : []);
   const frames = prepared.filter((frame) => wanted.has(frame.file));
   if (frames.length !== wanted.size) throw Object.assign(new Error('a selected picture is not one of the prepared pictures'), { status: 400 });
   const consent = await fetchFaceSetConsent();
   if (!consent.supported) throw Object.assign(new Error('the consent text of the research server changed. Update the Ghostyle Fuzzer'), { status: 409 });
   let manifest;
   try {
      manifest = faceSetCore.buildManifest({ frames, version: VERSION, job, fuzzerResultId: body.fuzzerResultId || null });
   } catch (error) { throw Object.assign(error, { status: 400 }); }
   const form = new FormData();
   form.append('manifest', JSON.stringify(manifest));
   for (const frame of frames) form.append('frames', new Blob([fs.readFileSync(path.join(faceSetDir(job), frame.file))], { type: 'image/jpeg' }), frame.file);
   const { ok, status, data } = await researchFetch(FACE_SETS_URL, { method: 'POST', body: form, timeoutMs: 120000 });
   if (!ok) throw Object.assign(new Error(data.message || `the research server answered HTTP ${status}`), { status: 502 });
   if (!data.ok || !faceSetCore.UUID.test(String(data.faceSetId)) || typeof data.deleteToken !== 'string' || data.deleteToken.length < 16) {
      throw Object.assign(new Error('the research server did not return a receipt'), { status: 502 });
   }
   const dropped = Array.isArray(data.dropped) ? data.dropped.filter((item) => item && faceSetCore.FRAME_FILE.test(item.file)).map((item) => ({ file: item.file, reason: String(item.reason || '').slice(0, 40) })) : [];
   const receipt = {
      faceSetId: data.faceSetId, deleteToken: data.deleteToken, endpoint: FACE_SETS_URL, researchUrl: consent.researchUrl,
      consentVersion: manifest.consentVersion, sentAt: new Date().toISOString(),
      sent: frames.length, accepted: Number.isSafeInteger(data.accepted) ? data.accepted : frames.length - dropped.length, dropped,
      linkedResultId: manifest.fuzzerResultId, pendingDays: Number.isSafeInteger(data.pendingDays) ? data.pendingDays : consent.limits.pendingDays,
      status: 'pending', checkedAt: null,
   };
   writeFaceSetReceipt(job, receipt);
   log(`job ${job.id}: face set ${receipt.faceSetId} sent (${receipt.accepted} of ${receipt.sent} pictures kept by the server)`);
   return faceSetCore.publicReceipt(receipt);
}

/** Ask the backend for the state of the face set (waiting, accepted, removed). */
async function checkFaceSet(job) {
   const receipt = readFaceSetReceipt(job);
   if (!receipt || !receipt.deleteToken) throw Object.assign(new Error('this job has no receipt of a face set'), { status: 404 });
   const { ok, status, data } = await researchFetch(`${receipt.endpoint}/${receipt.faceSetId}`, { headers: { 'X-Delete-Token': receipt.deleteToken }, timeoutMs: 15000 });
   if (!ok) throw Object.assign(new Error(status === 404 ? 'the research server does not know this face set' : data.message || `the research server answered HTTP ${status}`), { status: 502 });
   const known = ['pending', 'approved', 'rejected', 'expired', 'deleted'];
   receipt.status = known.includes(data.status) ? data.status : receipt.status;
   receipt.checkedAt = new Date().toISOString();
   writeFaceSetReceipt(job, receipt);
   return faceSetCore.publicReceipt(receipt);
}

/** Remove the pictures from the backend. The local receipt keeps the fact, not the token. */
async function deleteFaceSet(job) {
   const receipt = readFaceSetReceipt(job);
   if (!receipt || !receipt.deleteToken) throw Object.assign(new Error('this job has no receipt of a face set'), { status: 404 });
   const { status, data } = await researchFetch(`${receipt.endpoint}/${receipt.faceSetId}`, { method: 'DELETE', headers: { 'X-Delete-Token': receipt.deleteToken }, timeoutMs: 30000 });
   // 410: the pictures were already removed there (rejected, expired or deleted).
   if (status !== 200 && status !== 410) throw Object.assign(new Error(data.message || `the research server answered HTTP ${status}`), { status: 502 });
   const { deleteToken, ...rest } = receipt;
   const done = { ...rest, status: status === 200 ? 'deleted' : ['rejected', 'expired'].includes(receipt.status) ? receipt.status : 'deleted', deletedAt: new Date().toISOString() };
   writeFaceSetReceipt(job, done);
   log(`job ${job.id}: face set ${receipt.faceSetId} removed from the research server`);
   return faceSetCore.publicReceipt(done);
}

// ---------------------------------------------------------------------------
// The worker: one job at a time
// ---------------------------------------------------------------------------

let current = null; // { job, child, cancelRequested, shuttingDown }
let shuttingDown = false;
const children = new Set(); // detached fuzzer processes: never left behind if the server dies
function killGroup(child) { try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } }
process.on('exit', () => { for (const c of children) killGroup(c); });

function runFuzzer(job, args, onLine, { logOutput = true } = {}) {
   return new Promise((resolve) => {
      // Own process group: a SIGTERM/SIGINT sent to the group of npm or the server (docker stop, Ctrl-C) does not
      // reach the fuzzer directly; the server sends it SIGINT itself, so it finishes its trial and writes its top.
      const child = spawn(process.execPath, [FUZZ_CLI, ...args], { cwd: ROOT, env: process.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
      children.add(child);
      child.on('exit', () => children.delete(child));
      if (current && current.job === job) current.child = child;
      const tail = [];
      const take = (stream) => readline.createInterface({ input: stream }).on('line', (line) => {
         if (logOutput) appendLog(job.id, line);
         tail.push(line); if (tail.length > 30) tail.shift();
         if (onLine) onLine(line);
      });
      take(child.stdout); take(child.stderr);
      child.on('close', (code, signal) => { if (current && current.child === child) current.child = null; resolve({ code, signal, tail }); });
      child.on('error', (error) => { appendLog(job.id, `spawn error: ${error.message}`); resolve({ code: -1, signal: null, tail: [error.message] }); });
   });
}

async function quietReport(job) {
   if (!fs.existsSync(atlasJson(job))) return;
   const step = job.steps[job.steps.length - 1];
   appendLog(job.id, `\n--- report (intermediate) ---\n$ ${lf.commandLine(step.args)}`);
   await runFuzzer(job, step.args);
}

async function runJob(job) {
   if (job.geometryVersion !== fuzzCore.BAND_GEOMETRY_VERSION) {
      // Reuse the atlas and keep previous results, but measure every cell with
      // the current geometry before declaring a resumed job complete.
      job.geometryVersion = fuzzCore.BAND_GEOMETRY_VERSION;
      job.steps = job.steps.map((step) => {
         if (step.kind === 'atlas') return step;
         const { note, startedAt, endedAt, exitCode, ...definition } = step;
         return { ...definition, status: 'pending' };
      });
      job.stepIndex = 0;
      job.progress = { imprints: job.progress.imprints };
      appendLog(job.id, `\n=== band geometry ${job.geometryVersion}: measuring the trials with the new geometry ===`);
   }
   current = { job, child: null, cancelRequested: false };
   job.status = 'running';
   job.startedAt = job.startedAt || new Date().toISOString();
   job.error = null;
   saveJob(job);
   let lastSave = 0;
   const persist = (force) => { const now = Date.now(); if (force || now - lastSave > 2000) { lastSave = now; saveJob(job); } };
   log(`job ${job.id} starts at step ${job.stepIndex}`);
   for (let i = job.stepIndex; i < job.steps.length; i += 1) {
      const step = job.steps[i];
      if (step.status === 'done') continue;
      job.stepIndex = i;
      let args = step.args;
      let offset = 0;
      if (step.kind === 'atlas' && fs.existsSync(atlasJson(job))) {
         // An atlas from an interrupted run is complete only if pose-atlas.json was written (it is written last).
         step.status = 'done'; step.note = 'already built';
         job.progress.imprints = (readJson(atlasJson(job)) || { imprints: [] }).imprints.length;
         continue;
      }
      if (step.kind === 'trial') {
         const cell = job.plan.cells[step.cell];
         offset = trialsAlreadyDone(job, step);
         if (offset >= cell.trials) { step.status = 'done'; step.note = 'trials already in the log'; continue; }
         if (offset) {
            args = args.slice();
            args[args.indexOf('--seed') + 1] = String((cell.seed + offset) >>> 0);
            args[args.indexOf('--trials') + 1] = String(cell.trials - offset);
            step.note = `resumed after ${offset} trial(s)`;
         }
      }
      if (step.kind === 'atlas' && fs.existsSync(path.join(jobDir(job.id), job.atlasDirName))) {
         // A half-built atlas directory (no pose-atlas.json yet) is rebuilt from scratch.
         fs.rmSync(path.join(jobDir(job.id), job.atlasDirName), { recursive: true, force: true });
      }
      step.status = 'running';
      step.startedAt = new Date().toISOString();
      job.progress.current = null;
      persist(true);
      appendLog(job.id, `\n=== ${step.startedAt} step ${i + 1}/${job.steps.length}: ${step.title}${step.note ? ` (${step.note})` : ''} ===\n$ ${lf.commandLine(args)}`);
      const result = await runFuzzer(job, args, (line) => {
         const event = lf.parseLogLine(line);
         if (!event) return;
         if (event.type === 'trial' && offset) { event.done += offset; event.total += offset; }
         lf.applyProgress(job.progress, event);
         persist(false);
      });
      step.endedAt = new Date().toISOString();
      step.exitCode = result.code;
      if (current.cancelRequested || shuttingDown) {
         step.status = 'pending'; // a SIGINT-ed trial run exits 0 after fewer trials: resume picks up from the log
         break;
      }
      if (result.code !== 0) {
         step.status = 'failed';
         job.status = 'failed';
         const hint = step.kind === 'atlas' ? ' The atlas needs a face that face-api recognises in the video: check light, framing, and that the face is not too small.' : '';
         job.error = `${step.title} failed (exit ${result.code ?? result.signal}).${hint}\n${result.tail.slice(-8).join('\n')}`;
         break;
      }
      step.status = 'done';
      if (step.kind === 'atlas') job.progress.imprints = (readJson(atlasJson(job)) || { imprints: [] }).imprints.length;
      persist(true);
      if (step.kind === 'trial' || step.kind === 'catalog') await quietReport(job); // partial results on the page while the next cells run
   }
   if (shuttingDown) {
      job.status = 'queued'; // resume on the next start
      job.interrupted = (job.interrupted || 0) + 1;
      appendLog(job.id, `=== ${new Date().toISOString()} server stopping: the job will resume on the next start ===`);
   } else if (current.cancelRequested) {
      job.status = 'cancelled';
      job.finishedAt = new Date().toISOString();
      appendLog(job.id, `=== ${job.finishedAt} cancelled; results so far are kept ===`);
      await quietReport(job);
   } else if (job.status !== 'failed') {
      job.status = 'done';
      job.stepIndex = job.steps.length;
      job.finishedAt = new Date().toISOString();
      appendLog(job.id, `\n=== ${job.finishedAt} done ===`);
   } else {
      job.finishedAt = new Date().toISOString();
      await quietReport(job);
   }
   job.progress.current = null;
   saveJob(job);
   log(`job ${job.id} ${job.status}`);
   current = null;
}

let pumping = false;
async function pump() {
   if (pumping || shuttingDown) return;
   pumping = true;
   try {
      for (;;) {
         if (shuttingDown) break;
         const next = [...jobs.values()].filter((j) => j.status === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
         if (!next) break;
         try { await runJob(next); } catch (error) {
            log(`job ${next.id} crashed: ${error.stack}`);
            next.status = 'failed'; next.error = `internal error: ${error.message}`; saveJob(next); current = null;
         }
      }
   } finally { pumping = false; }
}

function cancelJob(job) {
   if (job.status === 'queued') {
      job.status = 'cancelled'; job.finishedAt = new Date().toISOString(); saveJob(job);
      appendLog(job.id, `=== ${job.finishedAt} cancelled before it started ===`);
      return;
   }
   if (!current || current.job !== job) return;
   current.cancelRequested = true;
   appendLog(job.id, `=== ${new Date().toISOString()} cancel requested: stopping after the current trial ===`);
   const child = current.child;
   if (child) {
      child.kill('SIGINT');
      setTimeout(() => { if (current && current.child === child) killGroup(child); }, STOP_GRACE_MS).unref();
   }
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const MIME = { '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.ndjson': 'application/x-ndjson', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.ico': 'image/x-icon' };

function send(res, status, body, headers = {}) {
   const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
   const payload = isJson ? JSON.stringify(body) : body;
   res.writeHead(status, { 'Content-Type': isJson ? 'application/json' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
   res.end(payload);
}
const fail = (res, status, message) => send(res, status, { error: message });

function readBody(req, limit = 2 * 1024 * 1024) {
   return new Promise((resolve, reject) => {
      const chunks = []; let size = 0;
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('request body too large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('body is not JSON')); } });
      req.on('error', reject);
   });
}

function serveFile(res, file, { download = null, csp = true, videoRequest = null } = {}) {
   fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) { fail(res, 404, 'not found'); return; }
      const headers = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
      if (csp) headers['Content-Security-Policy'] = `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ${feedbackEndpoint.origin}; frame-ancestors 'none'`;
      if (download) headers['Content-Disposition'] = `attachment; filename="${download.replace(/"/g, '')}"`;
      if (videoRequest) {
         headers['Accept-Ranges'] = 'bytes';
         const range = /^bytes=(\d*)-(\d*)$/.exec(videoRequest.headers.range || '');
         if (range && (range[1] || range[2])) {
            const start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
            const end = range[1] && range[2] ? Math.min(stat.size - 1, Number(range[2])) : stat.size - 1;
            if (start > end) {
               res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
               res.end();
               return;
            }
            headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
            headers['Content-Length'] = end - start + 1;
            res.writeHead(206, headers);
            if (videoRequest.method === 'HEAD') res.end();
            else fs.createReadStream(file, { start, end }).pipe(res);
            return;
         }
      }
      res.writeHead(200, headers);
      if (videoRequest?.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
   });
}

/** Resolve a path inside a base directory, or null when it escapes it. */
function inside(base, rel) {
   const target = path.resolve(base, `.${path.sep}${rel}`);
   return target === base || target.startsWith(base + path.sep) ? target : null;
}

function streamArchive(res, job, what) {
   const dir = jobDir(job.id);
   const a = job.atlasDirName;
   let entries;
   if (what === 'ghostyles') {
      fs.writeFileSync(path.join(dir, 'README.txt'), ghostylesReadme(job));
      const summary = readJson(summaryFile(job.id));
      const folders = [summary?.materialised, ...(summary?.models || []).map((model) => model.materialised)]
         .flatMap((list) => (list || []).slice().sort((x, y) => y.scores.escapeRate - x.scores.escapeRate).slice(0, 10))
         .map((item) => item.folder).filter((folder) => typeof folder === 'string' && /^runs\/[a-zA-Z0-9._-]+$/.test(folder));
      entries = ['README.txt', 'summary.json', `${a}/report.html`, `${a}/anchor.png`, ...folders.map((folder) => `${a}/${folder}`)];
   } else {
      entries = ['job.json', 'job.log', 'summary.json', 'recipes', `${a}/pose-atlas.json`, `${a}/trials.ndjson`, `${a}/models.ndjson`];
   }
   entries = entries.filter((e) => fs.existsSync(path.join(dir, e)));
   if (!entries.length) { fail(res, 404, 'nothing to download yet'); return; }
   const base = `${slug(job.label, 40)}-${what}`;
   const [cmd, args, ext, type] = HAS_ZIP ? ['zip', ['-r', '-q', '-', ...entries], 'zip', 'application/zip'] : ['tar', ['czf', '-', ...entries], 'tar.gz', 'application/gzip'];
   res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${base}.${ext}"`, 'Cache-Control': 'no-store' });
   const child = spawn(cmd, args, { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] });
   child.stdout.pipe(res);
   res.on('close', () => child.kill());
}

function ghostylesReadme(job) {
   const summary = readJson(summaryFile(job.id));
   const lines = [
      `Ghostyles from the Ghostyle Fuzzer — job ${job.id}: ${job.label}`,
      `video ${job.video.original}, preset ${job.plan.preset}, ${job.status}${job.finishedAt ? ` at ${job.finishedAt}` : ''}`,
      '',
      'Every number here is of one recognition model on this video. "Escaped" means that this model did not find the face,',
      'or did not recognise it; it is not a claim of protection against other face-recognition systems.',
      '',
      'Contents',
      `  ${job.atlasDirName}/report.html    open in a browser: every trial, sortable, with the evasion profile`,
      `  ${job.atlasDirName}/runs/<recipe-id>-<seed>/            the best patterns against face-api`,
      `  ${job.atlasDirName}/runs/<recipe-id>-<seed>-<model>/    the best patterns against another model`,
      '      fuzz-<recipe>-<options>-<seed>.json the Ghostyle (JSON); its "measured" field has the scores, "generator" the command that reproduces it',
      '      anchor-overlay.jpg        the frontal frame with the overlay',
      '      poses-overlay.jpg         every head pose with the overlay and its result',
      '      evasion-profile.csv       one row per pose: detection, distances, escaped',
      '  summary.json                  per-recipe summary and the materialised trials, best first',
      '',
      'Trying a Ghostyle in the lab: open the .json in the Ghostyle Editor (Show JSON, paste, Reload). To add it to a',
      'ghostmaxxing checkout, copy it into ghostyles/, add an entry to ghostyles.json, and run `npm run validate:ghostyles`',
      '(see https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer-report.html and https://ghostmaxxing.vecna.eu/docs/develop/ghostyle-authoring.html).',
      '',
      'escape = lost + descriptor: "lost" is the share of poses where the detector found no face, "descriptor" the',
      'share where a face was found but its descriptor is above the threshold from every clean pose (the identity moved).',
      'Each model has its own threshold (0.60 for face-api): do not compare a distance of one model with one of another.',
   ];
   for (const [name, list] of [['face-api', summary?.materialised], ...(summary?.models || []).map((model) => [model.name, model.materialised])]) {
      if (!list || !list.length) continue;
      lines.push('', `Best Ghostyles against ${name} (escape = lost + descriptor, face covered)`);
      for (const m of list.slice(0, 15)) lines.push(`  ${m.folder}  ${(100 * m.scores.escapeRate).toFixed(0)}% = ${(100 * m.scores.lostRate).toFixed(0)}% + ${(100 * m.scores.descriptorEscape).toFixed(0)}%, covered ${(100 * m.coverage).toFixed(0)}%`);
   }
   return `${lines.join('\n')}\n`;
}

async function handleUpload(req, res, url) {
   const name = String(url.searchParams.get('name') || 'video.mp4').slice(0, 200);
   const declared = Number(req.headers['content-length'] || 0);
   if (declared > MAX_UPLOAD) { fail(res, 413, `the file is larger than ${Math.round(MAX_UPLOAD / 1048576)} MB`); req.resume(); return; }
   fs.mkdirSync(UPLOADS_DIR, { recursive: true });
   const uploadId = crypto.randomBytes(8).toString('hex');
   const file = path.join(UPLOADS_DIR, `${uploadId}${path.extname(name).toLowerCase().replace(/[^.\w]/g, '') || '.mp4'}`);
   const out = fs.createWriteStream(file);
   let size = 0; let aborted = false;
   req.on('data', (c) => { size += c.length; if (size > MAX_UPLOAD && !aborted) { aborted = true; out.destroy(); fs.rmSync(file, { force: true }); fail(res, 413, 'upload too large'); req.destroy(); } });
   req.pipe(out);
   out.on('finish', () => {
      if (aborted) return;
      const probe = probeVideo(file);
      if (probe.error) { fs.rmSync(file, { force: true }); fail(res, 400, `not a readable video: ${probe.error.split('\n').pop().replace(file, name)}`); return; }
      fs.writeFileSync(`${file}.json`, JSON.stringify({ name, size, probe }));
      send(res, 200, { uploadId: path.basename(file), name, size, probe });
   });
   out.on('error', (error) => { if (!aborted) fail(res, 500, error.message); });
}

async function handleApi(req, res, url) {
   const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
   const method = req.method;
   // Mutating calls must carry a custom header: a cross-site page cannot add it without a CORS preflight, which is never granted.
   if (method !== 'GET' && req.headers['x-localfuzzer'] !== '1') { fail(res, 403, 'missing X-Localfuzzer header'); return; }

   if (parts[1] === 'info' && method === 'GET') {
      send(res, 200, {
         version: VERSION, tool: toolVersion, dataDir: DATA, cpus: os.cpus().length, arch: process.arch, memoryGb: Math.round(os.totalmem() / 1024 ** 3),
         presets: Object.fromEntries(Object.entries(lf.PRESETS).map(([k, p]) => [k, { label: p.label, description: p.description, plan: lf.tablePlan(p.plan) }])),
         recipes: bundledRecipes(), formerRecipes: formerRecipes(), paletteRules: fuzzCore.PALETTE_RULES, tableCells: lf.TABLE_CELLS.map((c) => c.name), zones: lf.ZONES, atlasDefaults: lf.ATLAS_DEFAULTS, newCell: lf.TABLE_CELLS[0],
         models: modelFiles.list(),
         reportActions, settings: savedSettings(), warnings: machineWarnings(), running: current ? current.job.id : null,
         feedback: { consentVersion: feedbackCore.CONSENT_VERSION, endpoint: FEEDBACK_URL },
         faceSets: { consentVersion: faceSetCore.CONSENT_VERSION, endpoint: FACE_SETS_URL, maxFrames: faceSetCore.MAX_FRAMES },
      });
      return;
   }
   if (parts[1] === 'settings' && method === 'PUT') {
      const body = await readBody(req);
      if (body.plan === null) { fs.rmSync(SETTINGS_FILE, { force: true }); send(res, 200, { ok: true }); return; }
      const { plan, errors } = lf.normalisePlan(body.plan, planContext());
      if (errors.length) { send(res, 400, { error: 'invalid settings', errors }); return; }
      writeJsonAtomic(SETTINGS_FILE, { plan, savedAt: new Date().toISOString() });
      send(res, 200, { ok: true, plan });
      return;
   }
   if (parts[1] === 'preview' && method === 'POST') {
      // Validation, the exact commands and the time estimate of a plan, before it is queued.
      const body = await readBody(req);
      const { plan, errors } = lf.normalisePlan(body.plan, planContext());
      if (errors.length) { send(res, 400, { error: 'invalid plan', errors }); return; }
      const videoSeconds = Number(body.duration) || 30;
      const speeds = knownSpeeds(plan.gpu);
      const at = (factor) => lf.expectedImprints(plan, factor);
      const seconds = (imprints) => lf.estimateRemaining(plan, { stepIndex: 0, progress: { imprints } }, videoSeconds, speeds);
      const table = (imprints) => lf.tableSeconds(plan, { imprints, videoSeconds, speeds });
      const steps = lf.buildSteps(lf.runnablePlan(plan), {
         video: '$DATA/jobs/<job>/video/<video>', atlasDir: '$DATA/jobs/<job>/<atlas>', summaryJson: '$DATA/jobs/<job>/summary.json',
         recipePath: (cell, i) => (typeof cell.recipe === 'string' ? `scripts-dev/ghostyle-fuzz/recipes/${cell.recipe}` : `$DATA/jobs/<job>/recipes/${i + 1}-${slug(cell.name)}.json`),
      });
      send(res, 200, {
         plan, trials: lf.experimentsOf(plan).reduce((s, e) => s + plan.cells[e.cell].trials, 0),
         estimate: { low: seconds(at(0.55)), typical: seconds(at(1)), high: seconds(at(1.7)) },
         // Each square of the table, selected or not: the page adds them when a square changes.
         table: { low: table(at(0.55)), typical: table(at(1)), high: table(at(1.7)) },
         commands: steps.map((s) => lf.commandLine(s.args)),
      });
      return;
   }
   if (parts[1] === 'models') {
      if (parts.length === 2 && method === 'GET') { send(res, 200, { models: modelFiles.list() }); return; }
      if (parts[3] === 'install' && method === 'POST') {
         if (!modelFiles.has(parts[2])) { fail(res, 404, 'no such model'); return; }
         if (!modelFiles.isReady(parts[2])) modelFiles.install(parts[2]); // it never rejects: the state has the error
         send(res, 202, { models: modelFiles.list() });
         return;
      }
   }
   if (parts[1] === 'upload' && method === 'PUT') { await handleUpload(req, res, url); return; }
   if (parts[1] === 'compare' && method === 'POST') {
      const body = await readBody(req);
      const picked = (body.jobIds || []).map((id) => jobs.get(id)).filter(Boolean);
      if (picked.length < 2) { fail(res, 400, 'pick at least two jobs'); return; }
      const missing = picked.filter((j) => !fs.existsSync(atlasJson(j)));
      if (missing.length) { fail(res, 400, `no atlas yet for ${missing.map((j) => j.label).join(', ')}`); return; }
      fs.mkdirSync(COMPARE_DIR, { recursive: true });
      const output = path.join(COMPARE_DIR, `compare-${newJobId()}.txt`);
      const r = spawnSync(process.execPath, [FUZZ_CLI, 'compare', ...picked.flatMap((j) => ['--atlas', atlasJson(j)]), '--output', output], { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
      if (r.status !== 0) { fail(res, 500, String(r.stderr || 'compare failed').trim().split('\n').slice(-3).join(' ')); return; }
      send(res, 200, { text: fs.readFileSync(output, 'utf8'), file: path.basename(output), jobs: picked.map((j) => ({ id: j.id, label: j.label, atlas: j.atlasDirName })) });
      return;
   }
   if (parts[1] === 'jobs' && parts.length === 2) {
      if (method === 'GET') {
         const list = [...jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((j) => publicJob(j));
         send(res, 200, { jobs: list, running: current ? current.job.id : null });
         return;
      }
      if (method === 'POST') {
         const body = await readBody(req);
         const { plan: table, errors } = lf.normalisePlan(body.plan, planContext());
         if (errors.length) { send(res, 400, { error: 'invalid plan', errors }); return; }
         const plan = lf.runnablePlan(table);
         const missing = modelFiles.list().filter(({ id, state }) => state !== 'ready' && lf.experimentsOf(plan).some((e) => e.model === id));
         if (missing.length) { send(res, 400, { error: 'invalid plan', errors: missing.map(({ label }) => `${label}: the files of the model are not on this computer. Download them, or remove its experiments.`) }); return; }
         let video; let probe; let reuseAtlasFrom = null;
         if (body.fromJob) {
            const src = jobs.get(body.fromJob);
            if (!src) { fail(res, 404, 'no such job to reuse the video of'); return; }
            const srcVideo = path.join(jobDir(src.id), 'video', src.video.name);
            if (!fs.existsSync(srcVideo)) { fail(res, 400, 'that job no longer has its video'); return; }
            video = { name: src.video.original, copyFrom: srcVideo }; probe = src.video.probe;
            if (JSON.stringify(src.plan.atlas) === JSON.stringify(plan.atlas) && fs.existsSync(atlasJson(src))) reuseAtlasFrom = src;
         } else {
            const uploadId = path.basename(String(body.uploadId || ''));
            const file = path.join(UPLOADS_DIR, uploadId);
            const meta = readJson(`${file}.json`);
            if (!uploadId || !fs.existsSync(file) || !meta) { fail(res, 400, 'upload not found: send the video again'); return; }
            video = { name: meta.name, moveFrom: file }; probe = meta.probe;
            fs.rmSync(`${file}.json`, { force: true });
         }
         const job = createJob({ label: String(body.label || '').trim().slice(0, 80), plan, video, probe, reuseAtlasFrom });
         log(`job ${job.id} queued (${plan.preset}, ${lf.experimentsOf(plan).length} experiment(s))`);
         setImmediate(pump);
         send(res, 201, publicJob(job, { full: true }));
         return;
      }
   }
   if (parts[1] === 'jobs' && parts[2]) {
      const job = jobs.get(parts[2]);
      if (!job) { fail(res, 404, 'no such job'); return; }
      const action = parts[3];
      if (rebuilding.has(job.id) && (method === 'DELETE' || action === 'report')) {
         fail(res, 409, 'The report is being rebuilt.');
         return;
      }
      if (action === 'report' && method === 'POST' && parts.length === 4) {
         if (job.status !== 'done') { fail(res, 409, 'Select a completed job.'); return; }
         rebuilding.add(job.id);
         try {
            const result = await runFuzzer(job, ['report', '--atlas', atlasJson(job), '--rebuild'], null, { logOutput: false });
            if (result.code !== 0) { fail(res, 422, result.tail.at(-1) || 'The report could not be rebuilt.'); return; }
            send(res, 200, { ok: true });
         } finally {
            rebuilding.delete(job.id);
         }
         return;
      }
      if (!action && method === 'GET') { send(res, 200, publicJob(job, { full: true })); return; }
      if (!action && method === 'DELETE') {
         if (current && current.job === job) { fail(res, 409, 'the job is running: cancel it first'); return; }
         // The receipt in the job folder is the only way to delete the pictures from the research server.
         if (faceSetCore.isLive(readFaceSetReceipt(job)) && url.searchParams.get('force') !== '1') {
            send(res, 409, { error: 'this job has the receipt of a face set that is on the research server', faceSet: true });
            return;
         }
         jobs.delete(job.id);
         fs.rmSync(jobDir(job.id), { recursive: true, force: true });
         log(`job ${job.id} deleted`);
         send(res, 200, { ok: true });
         return;
      }
      if (action === 'log' && method === 'GET') {
         const file = jobLog(job.id);
         const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
         let from = Number(url.searchParams.get('from') || 0);
         if (!(from >= 0) || from > size) from = 0;
         if (url.searchParams.get('tail')) from = Math.max(0, size - Number(url.searchParams.get('tail')));
         const length = Math.min(size - from, 512 * 1024);
         const buffer = Buffer.alloc(length);
         if (length) { const fd = fs.openSync(file, 'r'); fs.readSync(fd, buffer, 0, length, from); fs.closeSync(fd); }
         send(res, 200, { from, to: from + length, size, text: buffer.toString('utf8') });
         return;
      }
      if (action === 'cancel' && method === 'POST') {
         if (!['queued', 'running'].includes(job.status)) { fail(res, 409, `the job is ${job.status}`); return; }
         cancelJob(job);
         send(res, 200, publicJob(job));
         return;
      }
      if (action === 'resume' && method === 'POST') {
         if (!['cancelled', 'failed'].includes(job.status)) { fail(res, 409, `the job is ${job.status}`); return; }
         job.status = 'queued'; job.error = null; job.finishedAt = null;
         for (const s of job.steps) if (s.status === 'failed' || s.status === 'running') s.status = 'pending';
         job.stepIndex = job.steps.findIndex((s) => s.status !== 'done');
         if (job.stepIndex < 0) job.stepIndex = job.steps.length - 1;
         appendLog(job.id, `\n=== ${new Date().toISOString()} resumed from the page ===`);
         saveJob(job);
         setImmediate(pump);
         send(res, 200, publicJob(job));
         return;
      }
      if (action === 'download' && method === 'GET') {
         const what = url.searchParams.get('what');
         if (!['ghostyles', 'logs'].includes(what)) { fail(res, 400, 'what=ghostyles or what=logs'); return; }
         streamArchive(res, job, what);
         return;
      }
      if (action === 'feedback-package' && method === 'POST') {
         const body = await readBody(req);
         send(res, 200, feedbackPayload(job, body));
         return;
      }
      if (action === 'feedback' && method === 'POST') {
         const body = await readBody(req);
         if (body.consentVersion !== feedbackCore.CONSENT_VERSION || body.consent !== true) { fail(res, 400, 'explicit consent is required for this submission'); return; }
         const receipt = await submitFeedback(feedbackPayload(job, body));
         send(res, 201, receipt);
         return;
      }
      if (action === 'face-set') {
         const step = parts[4];
         try {
            if (!step && method === 'GET') { send(res, 200, faceSetState(job)); return; }
            if (step === 'consent' && method === 'GET') { send(res, 200, await fetchFaceSetConsent()); return; }
            if (step === 'prepare' && method === 'POST') { prepareFaceSet(job); send(res, 200, faceSetState(job)); return; }
            if (step === 'send' && method === 'POST') { const receipt = await sendFaceSet(job, await readBody(req)); send(res, 201, { ...faceSetState(job), receipt }); return; }
            if (step === 'check' && method === 'POST') { const receipt = await checkFaceSet(job); send(res, 200, { ...faceSetState(job), receipt }); return; }
            if (step === 'receipt' && method === 'POST') {
               // The only call that gives the delete token to the page: the participant saves it as a file.
               const receipt = readFaceSetReceipt(job);
               if (!receipt) { fail(res, 404, 'this job has no receipt of a face set'); return; }
               const { faceSetId, deleteToken = null, endpoint, sentAt, status } = receipt;
               send(res, 200, { faceSetId, deleteToken, endpoint, sentAt, status, howToDelete: deleteToken ? `curl -X DELETE -H "X-Delete-Token: ${deleteToken}" ${endpoint}/${faceSetId}` : null });
               return;
            }
            if (!step && method === 'DELETE') { const receipt = await deleteFaceSet(job); send(res, 200, { ...faceSetState(job), receipt }); return; }
         } catch (error) {
            fail(res, error.status || 502, error.message);
            return;
         }
      }
   }
   fail(res, 404, 'unknown API call');
}

function handle(req, res) {
   const hostHeader = String(req.headers.host || '').toLowerCase();
   const hostName = hostHeader.startsWith('[') ? hostHeader.slice(0, hostHeader.indexOf(']') + 1) : hostHeader.split(':')[0];
   if (!ALLOWED_HOSTS.has(hostName)) {
      // DNS-rebinding guard: a page on another origin that resolves its name to 127.0.0.1 gets nothing.
      fail(res, 421, `host ${hostName} not allowed; open http://localhost:${PORT}/ or set LOCALFUZZER_ALLOWED_HOSTS`);
      return;
   }
   let url;
   try { url = new URL(req.url, `http://${hostHeader || 'localhost'}`); } catch { fail(res, 400, 'bad url'); return; }
   const p = decodeURIComponent(url.pathname);
   if (p.startsWith('/api/')) {
      handleApi(req, res, url).catch((error) => { log(`API error: ${error.stack}`); if (!res.headersSent) fail(res, 500, error.message); });
      return;
   }
   if (req.method !== 'GET' && req.method !== 'HEAD') { fail(res, 405, 'method not allowed'); return; }
   // Files of a job: report.html, images, Ghostyles, summary, log.
   let m;
   if ((m = /^\/jobs\/([\w-]+)\/files\/(.+)$/.exec(p))) {
      const job = jobs.get(m[1]);
      const file = job && inside(jobDir(job.id), m[2]);
      // The receipt of a face set has the delete token: it is not a file of the page.
      if (!file || file === faceSetReceiptFile(job)) { fail(res, 404, 'not found'); return; }
      const videoRequest = file === path.join(jobDir(job.id), 'video', job.video.name) ? req : null;
      serveFile(res, file, { csp: false, videoRequest, download: url.searchParams.get('download') ? path.basename(file) : null });
      return;
   }
   if (p === '/' || p === '/index.html') { serveFile(res, path.join(PUBLIC_DIR, 'index.html')); return; }
   if (SHARED_FILES.test(p)) { serveFile(res, path.join(ROOT, p)); return; }
   const file = inside(PUBLIC_DIR, p.slice(1));
   if (file) { serveFile(res, file); return; }
   fail(res, 404, 'not found');
}

// ---------------------------------------------------------------------------

async function main() {
   fuzzCore = await import(pathToFileURL(path.join(ROOT, 'scripts-dev', 'ghostyle-fuzz', 'fuzz-core.mjs')).href);
   const fromModels = (name) => import(pathToFileURL(path.join(ROOT, 'scripts-dev', 'recognition-models', name)).href);
   modelFiles = createModelFiles({
      engines: (await fromModels('engines.mjs')).ENGINES, files: await fromModels('models.mjs'), log,
      hasRuntime: () => fs.existsSync(path.join(ROOT, 'node_modules', 'onnxruntime-web', 'dist', 'ort.wasm.min.mjs')),
   });
   const v = spawnSync(process.execPath, [FUZZ_CLI, '--version'], { encoding: 'utf8' });
   toolVersion = String(v.stdout || '').trim() || '?';
   for (const d of [DATA, JOBS_DIR, UPLOADS_DIR, COMPARE_DIR]) fs.mkdirSync(d, { recursive: true });
   try { fs.accessSync(DATA, fs.constants.W_OK); } catch { throw new Error(`the data directory ${DATA} is not writable by uid ${process.getuid ? process.getuid() : '?'}`); }
   // Uploads that never became a job (page closed before "Start") are dropped after a day.
   for (const f of fs.readdirSync(UPLOADS_DIR)) {
      const file = path.join(UPLOADS_DIR, f);
      if (Date.now() - fs.statSync(file).mtimeMs > 24 * 3600 * 1000) fs.rmSync(file, { force: true });
   }
   if (spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status !== 0) throw new Error('ffprobe is not on PATH');
   loadJobs();
   const server = http.createServer(handle);
   server.requestTimeout = 0; // uploads of large videos
   server.headersTimeout = 60000;
   server.listen(PORT, HOST, () => {
      log(`${toolVersion}, localfuzzer ${VERSION}: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/  data: ${DATA}  (${jobs.size} job(s))`);
      for (const w of machineWarnings()) log(`warning: ${w}`);
      setImmediate(pump);
   });
   const stop = (signal) => {
      if (shuttingDown) { log('second signal: exiting now'); process.exit(1); }
      shuttingDown = true;
      log(`${signal}: stopping; the running job stops after its current trial and resumes on the next start`);
      server.close();
      const child = current && current.child;
      if (!child) { process.exit(0); return; }
      child.kill('SIGINT');
      const timer = setTimeout(() => { killGroup(child); }, STOP_GRACE_MS);
      const wait = setInterval(() => { if (!current) { clearTimeout(timer); clearInterval(wait); process.exit(0); } }, 250);
   };
   process.on('SIGTERM', () => stop('SIGTERM'));
   process.on('SIGINT', () => stop('SIGINT'));
}

main().catch((error) => { process.stderr.write(`localfuzzer: ${error.message}\n`); process.exit(1); });
