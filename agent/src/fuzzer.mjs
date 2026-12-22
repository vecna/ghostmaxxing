/**
 * @module agent/fuzzer
 * @description Client of the Ghostyle Fuzzer service that runs on this
 * computer (scripts-dev/localfuzzer/server.cjs, usually in Docker on port
 * 11111). The MCP tools call these functions. Nothing here goes to the
 * internet: every request goes to the local service.
 */
import { openAsBlob, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi'];

/** Text for the agent when the service does not answer. */
export const START_HELP = [
   'The Ghostyle Fuzzer does not answer on this computer.',
   'Ask the user to start it with Docker:',
   '  docker run -d --name ghostmaxxing -p 127.0.0.1:11111:11111 --shm-size=1g --stop-timeout 120 -v ghostmaxxing-data:/data ghcr.io/vecna/ghostmaxxing:latest',
   'If the container exists already: docker start ghostmaxxing',
   'Guide: https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer.html',
].join('\n');

export class FuzzerError extends Error {}

/**
 * Makes a client for one fuzzer address.
 * @param {object} [options]
 * @param {string} [options.baseUrl] Address of the service.
 * @param {string} [options.videoDir] If set, videos must be in this folder.
 * @param {string} [options.outputDir] Folder for saved Ghostyles.
 * @returns {object} Functions that call the service.
 */
export function createFuzzerClient(options = {}) {
   const baseUrl = String(options.baseUrl || process.env.GHOSTMAXXING_FUZZER_URL || 'http://127.0.0.1:11111').replace(/\/+$/, '');
   const videoDir = options.videoDir || process.env.GHOSTMAXXING_VIDEO_DIR || null;
   const outputDir = path.resolve(options.outputDir || process.env.GHOSTMAXXING_OUTPUT_DIR || path.join(os.homedir(), 'ghostmaxxing-ghostyles'));

   async function request(pathname, { method = 'GET', body, json = true, timeout = 30000 } = {}) {
      const headers = {};
      if (method !== 'GET') headers['X-Localfuzzer'] = '1';
      let payload = body;
      if (body !== undefined && !(body instanceof Blob)) {
         headers['Content-Type'] = 'application/json';
         payload = JSON.stringify(body);
      } else if (body instanceof Blob) {
         headers['Content-Type'] = 'application/octet-stream';
      }
      let response;
      try {
         response = await fetch(`${baseUrl}${pathname}`, { method, headers, body: payload, signal: AbortSignal.timeout(timeout) });
      } catch (error) {
         if (error.name === 'TimeoutError') throw new FuzzerError(`The Ghostyle Fuzzer did not answer in ${Math.round(timeout / 1000)} seconds.`);
         throw new FuzzerError(START_HELP);
      }
      if (!json) {
         if (!response.ok) throw new FuzzerError(`The Ghostyle Fuzzer answered ${response.status} for ${pathname}.`);
         return response;
      }
      let data = null;
      try { data = await response.json(); } catch { data = null; }
      if (!response.ok) {
         const detail = data && (data.errors ? data.errors.join('; ') : data.error || data.message);
         throw new FuzzerError(`The Ghostyle Fuzzer answered ${response.status}: ${detail || 'no detail'}.`);
      }
      return data;
   }

   /** Checks a video path that the agent gave. Returns the absolute path. */
   function checkVideoPath(videoPath) {
      if (typeof videoPath !== 'string' || !path.isAbsolute(videoPath)) throw new FuzzerError('video_path must be an absolute path on this computer.');
      const resolved = path.resolve(videoPath);
      if (videoDir) {
         const root = path.resolve(videoDir) + path.sep;
         if (!(resolved + path.sep).startsWith(root)) throw new FuzzerError(`This server accepts videos from ${path.resolve(videoDir)} only.`);
      }
      if (!existsSync(resolved) || !statSync(resolved).isFile()) throw new FuzzerError(`No file at ${resolved}.`);
      if (!VIDEO_EXTENSIONS.includes(path.extname(resolved).toLowerCase())) throw new FuzzerError(`The file must be a video (${VIDEO_EXTENSIONS.join(', ')}).`);
      return resolved;
   }

   return {
      baseUrl,
      outputDir,
      info: () => request('/api/info'),
      listJobs: () => request('/api/jobs'),
      getJob: (id) => request(`/api/jobs/${encodeURIComponent(id)}`),
      cancelJob: (id) => request(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} }),
      async jobLog(id, tail = 4000) {
         return request(`/api/jobs/${encodeURIComponent(id)}/log?tail=${Math.max(200, Math.min(60000, tail))}`);
      },
      /** Copies a video into the fuzzer. The service checks that it is a video. */
      async uploadVideo(videoPath) {
         const resolved = checkVideoPath(videoPath);
         const blob = await openAsBlob(resolved);
         return request(`/api/upload?name=${encodeURIComponent(path.basename(resolved))}`, { method: 'PUT', body: blob, timeout: 10 * 60 * 1000 });
      },
      createJob: (body) => request('/api/jobs', { method: 'POST', body }),
      /** Asks the service to check a plan and to estimate its duration. It starts nothing. */
      previewPlan: (plan, duration) => request('/api/preview', { method: 'POST', body: duration ? { plan, duration } : { plan } }),
      /** Reads one file of a job: a Ghostyle, an image, a CSV file. */
      async jobFile(job, relativePath, { maxBytes = 6 * 1024 * 1024 } = {}) {
         const clean = String(relativePath).split('/').map(encodeURIComponent).join('/');
         const response = await request(`/jobs/${encodeURIComponent(job.id)}/files/${encodeURIComponent(job.atlasDirName)}/${clean}`, { json: false, timeout: 60000 });
         const buffer = Buffer.from(await response.arrayBuffer());
         if (buffer.length > maxBytes) throw new FuzzerError(`The file ${relativePath} is larger than ${Math.round(maxBytes / 1048576)} MB.`);
         return buffer;
      },
      fileUrl: (job, relativePath) => `${baseUrl}/jobs/${job.id}/files/${job.atlasDirName}/${relativePath}`,
      reportUrl: (job) => `${baseUrl}/jobs/${job.id}/files/${job.atlasDirName}/report.html`,
      /** Writes files of one Ghostyle below the output folder. Returns the paths. */
      saveFiles(folders, files) {
         const folder = path.join(outputDir, ...folders.map((name) => String(name).replace(/[^\w-]/g, '_')));
         mkdirSync(folder, { recursive: true });
         return files.map(({ name, buffer }) => {
            const target = path.join(folder, path.basename(name));
            writeFileSync(target, buffer);
            return target;
         });
      },
   };
}

/** Rounds a rate between 0 and 1 to a percentage with one decimal. */
const pct = (value) => (Number.isFinite(value) ? Math.round(value * 1000) / 10 : null);

/** The scores of one trial, with names that an agent can read. */
export function readableScores(scores = {}) {
   return {
      escape_percent: pct(scores.escapeRate),
      lost_percent: pct(scores.lostRate),
      descriptor_escape_percent: pct(scores.descriptorEscape),
      worst_case_distance: Number.isFinite(scores.worstCase) ? scores.worstCase : null,
      median_margin: Number.isFinite(scores.medianMargin) ? scores.medianMargin : null,
      poses: scores.imprints ?? null,
      poses_with_no_face_found: scores.lost ?? null,
   };
}

/**
 * A short form of a job for the agent: state, progress and, when there are
 * results, the best Ghostyles.
 * @param {object} job A job from the service (full form).
 * @param {object} [options]
 * @param {number} [options.top] How many Ghostyles to list.
 * @param {string} [options.reportUrl] Address of the HTML report.
 * @returns {object} The short form.
 */
export function summariseJob(job, { top = 5, reportUrl = null } = {}) {
   const out = {
      job_id: job.id,
      label: job.label || null,
      status: job.status,
      percent: job.percent,
      seconds_left: job.etaSeconds,
      step: job.steps && job.steps[job.stepIndex] ? job.steps[job.stepIndex].title : null,
      error: job.error || null,
      video: job.video ? job.video.original || job.video.name : null,
      preset: job.preset || null,
   };
   const summary = job.summary;
   if (!summary) return out;
   out.match_threshold = summary.threshold;
   out.atlas = {
      clean_poses: summary.atlas.imprints,
      head_turn_degrees: summary.atlas.yaw,
      head_tilt_degrees: summary.atlas.pitch,
      noise_floor_median: summary.atlas.noiseFloor ? summary.atlas.noiseFloor.median : null,
      poses_that_cannot_be_scored: summary.atlas.unrecognisedBins,
   };
   out.recipes = (summary.recipes || []).map((row) => ({
      recipe_id: row.recipeId,
      trials: row.trials,
      complete_trials: row.complete,
      mean_escape_percent: pct(row.escape),
      mean_lost_percent: pct(row.lostRate),
      mean_descriptor_escape_percent: pct(row.descriptorEscape),
      mean_coverage_percent: pct(row.coverage),
   }));
   out.ghostyles = (summary.materialised || []).slice(0, top).map((item, index) => ({
      rank: index + 1,
      seed: item.seed,
      recipe_id: item.recipeId,
      ...readableScores(item.scores),
      coverage_percent: pct(item.coverage),
      colours: item.palette || [],
      pruned: Boolean(item.pruned),
   }));
   out.ghostyles_available = (summary.materialised || []).length;
   if (reportUrl) out.report_url = reportUrl;
   return out;
}

/** Finds one Ghostyle of a job by rank (1 is the best) or by seed. */
export function pickGhostyle(job, { rank, seed, recipe_id: recipeId } = {}) {
   const list = (job.summary && job.summary.materialised) || [];
   if (!list.length) throw new FuzzerError('This job has no Ghostyles yet. Call fuzzer_get_job to see its state.');
   let item;
   if (seed !== undefined && seed !== null) {
      item = list.find((entry) => entry.seed === seed && (!recipeId || entry.recipeId === recipeId));
      if (!item) throw new FuzzerError(`No Ghostyle with seed ${seed} in this job.`);
   } else {
      const index = (rank || 1) - 1;
      item = list[index];
      if (!item) throw new FuzzerError(`This job has ${list.length} Ghostyles. Rank ${rank} does not exist.`);
   }
   return { item, rank: list.indexOf(item) + 1 };
}
