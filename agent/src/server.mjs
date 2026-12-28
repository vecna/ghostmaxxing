/**
 * @module agent/server
 * @description The Ghostmaxxing MCP server: the list of tools that an AI agent
 * can call. The fuzzer_* tools use the Ghostyle Fuzzer on this computer. The
 * catalogue_* and research_* tools read the public Ghostmaxxing server.
 *
 * Privacy: a tool result goes to the model that the agent uses. The images
 * that fuzzer_get_ghostyle returns show the face in the video. agent/README.md
 * says this to the user.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { createFuzzerClient, FuzzerError, summariseJob, pickGhostyle, readableScores } from './fuzzer.mjs';
import { createCatalogueClient, CatalogueError } from './catalogue.mjs';
import { INSTRUCTIONS, TOPICS, findGhostylePrompt } from './reference.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const VERSION = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;

const text = (value) => ({ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) });
const ok = (value, extra = []) => ({ content: [text(value), ...extra] });
const fail = (message) => ({ content: [text(message)], isError: true });

/** Runs a tool and changes an expected error into a tool error for the agent. */
function guarded(handler) {
   return async (args) => {
      try {
         return await handler(args || {});
      } catch (error) {
         if (error instanceof FuzzerError || error instanceof CatalogueError) return fail(error.message);
         return fail(`Unexpected error: ${error.message}`);
      }
   };
}

const cellSchema = z.object({
   name: z.string().max(40).optional().describe('Short name of this cell, for the report.'),
   recipe: z.string().optional().describe('File name of a bundled recipe, for example "three-bands.json". fuzzer_status lists them.'),
   custom_recipe: z.record(z.string(), z.any()).optional().describe('A recipe object in the same format as the bundled recipes. Use it in place of "recipe".'),
   trials: z.number().int().min(1).max(500).describe('How many random Ghostyles to make and measure.'),
   seed: z.number().int().min(0).optional().describe('First seed. Default 1. The same seed, recipe and video give the same Ghostyle.'),
   top: z.number().int().min(1).max(50).optional().describe('How many of the best Ghostyles to save as files. Default 10.'),
   color: z.string().optional().describe('Use one colour for all shapes, for example "white", "black" or "#ff0000". Default: the fuzzer selects colours that contrast with the skin.'),
   zones: z.array(z.enum(['forehead', 'eyes', 'nose-cheeks', 'mouth-chin'])).optional().describe('Put shapes in these face zones only.'),
   count: z.number().int().min(1).max(50).optional().describe('Number of shapes, 2 to 4 for circles. Default: the number of the recipe.'),
   length_cm: z.number().min(0.1).max(30).optional().describe('Length of the bands or lines in centimetres. Not for circles. Default: the length of the recipe.'),
   opacity: z.number().gt(0).max(1).optional().describe('Opacity of the paint, 1 hides the skin. Default: the opacity of the recipe.'),
   palette: z.enum(['lightness', 'perceptual', 'any-colour']).optional().describe('How the colours contrast with the skin: the largest difference in lightness, the largest perceived difference, or any colour. Not with color. Default: the rule of the recipe.'),
   no_overlap: z.boolean().optional().describe('Shapes do not go on top of other shapes.'),
});

/**
 * Makes the server with all its tools.
 * @param {object} [options]
 * @param {object} [options.fuzzer] Options for the fuzzer client (baseUrl, videoDir, outputDir).
 * @param {object} [options.catalogue] Options for the catalogue client (baseUrl).
 * @returns {McpServer} The server, not yet connected to a transport.
 */
export function createServer(options = {}) {
   const fuzzer = createFuzzerClient(options.fuzzer);
   const catalogue = createCatalogueClient(options.catalogue);
   const server = new McpServer({ name: 'ghostmaxxing', title: 'Ghostmaxxing', version: VERSION }, { instructions: INSTRUCTIONS });

   // ----- Ghostyle Fuzzer, on this computer ---------------------------------

   server.registerTool('fuzzer_status', {
      title: 'Ghostyle Fuzzer status',
      description: 'Checks that the Ghostyle Fuzzer runs on this computer. Returns its version, the presets, the bundled recipes, the face zones and the job that runs now. Call it first.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async () => {
      const info = await fuzzer.info();
      return ok({
         running: true,
         address: fuzzer.baseUrl,
         version: info.version,
         fuzzer: info.tool,
         processors: info.cpus,
         warnings: info.warnings,
         job_running_now: info.running,
         presets: Object.fromEntries(Object.entries(info.presets).map(([key, preset]) => [key, {
            description: preset.description,
            cells: preset.plan.cells.length,
            trials: preset.plan.cells.reduce((sum, cell) => sum + cell.trials, 0),
         }])),
         face_zones: info.zones,
         recipes: info.recipes,
         saved_ghostyles_folder: fuzzer.outputDir,
      });
   }));

   server.registerTool('fuzzer_start_job', {
      title: 'Start a Ghostyle Fuzzer job',
      description: [
         'Starts a job: the fuzzer finds the clean poses of the face in a video, draws many random Ghostyles on each pose and measures each one.',
         'Give video_path for a new video, or from_job to use the video of an earlier job again (faster: the clean poses are made one time).',
         'Give preset ("quick" is about 15 to 45 minutes) or cells (your own list of recipes).',
         'The job runs in the background. The tool returns immediately with a job identifier. Check it with fuzzer_get_job.',
         'Use a video only if the person in it agreed to the test.',
      ].join(' '),
      inputSchema: z.object({
         video_path: z.string().optional().describe('Absolute path of a video file on this computer.'),
         from_job: z.string().optional().describe('Identifier of an earlier job. Its video is used again.'),
         preset: z.enum(['quick', 'standard', 'deep']).optional().describe('A ready plan. quick: 3 recipes x 30 trials. standard: 5 recipes x 25 trials, 1 to 3 hours. deep: 5 recipes x 100 trials, 3 to 10 hours.'),
         cells: z.array(cellSchema).min(1).max(12).optional().describe('Your own plan: one entry for each recipe to test.'),
         label: z.string().max(80).optional().describe('A name for the job.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
   }, guarded(async (args) => {
      if (Boolean(args.video_path) === Boolean(args.from_job)) return fail('Give one of video_path or from_job, not the two and not none.');
      if (Boolean(args.preset) === Boolean(args.cells)) return fail('Give one of preset or cells, not the two and not none.');
      const info = await fuzzer.info();
      let source = null;
      if (args.from_job) source = await fuzzer.getJob(args.from_job);

      let plan;
      if (args.preset) {
         plan = structuredClone(info.presets[args.preset].plan);
      } else {
         const cells = args.cells.map((cell, index) => {
            if (Boolean(cell.recipe) === Boolean(cell.custom_recipe)) throw new FuzzerError(`Cell ${index + 1}: give one of recipe or custom_recipe.`);
            let recipe = cell.custom_recipe;
            if (cell.recipe) {
               recipe = cell.recipe.endsWith('.json') ? cell.recipe : `${cell.recipe}.json`;
               if (!info.recipes[recipe]) throw new FuzzerError(`Cell ${index + 1}: no bundled recipe "${recipe}". Bundled recipes: ${Object.keys(info.recipes).join(', ')}.`);
            }
            const out = { name: cell.name || `cell-${index + 1}`, recipe, trials: cell.trials };
            if (cell.seed !== undefined) out.seed = cell.seed;
            if (cell.top !== undefined) out.top = cell.top;
            if (cell.zones) out.zones = cell.zones;
            if (cell.count !== undefined) out.count = cell.count;
            if (cell.length_cm !== undefined) out.lengthCm = cell.length_cm;
            if (cell.opacity !== undefined) out.opacity = cell.opacity;
            if (cell.palette) out.palette = cell.palette;
            if (cell.no_overlap !== undefined) out.noOverlap = cell.no_overlap;
            if (cell.color) { out.color = cell.color; out.paired = false; }
            return out;
         });
         // Same atlas settings as the earlier job, thus the fuzzer uses its clean poses again.
         const atlas = source ? source.plan.atlas : info.presets.quick.plan.atlas;
         plan = { atlas, cells };
      }

      // The service checks the plan. Do this before the video is copied.
      await fuzzer.previewPlan(plan);
      const body = { label: args.label || '', plan };
      let duration = null;
      if (source) {
         body.fromJob = source.id;
         duration = source.video && source.video.probe ? source.video.probe.duration : null;
      } else {
         const upload = await fuzzer.uploadVideo(args.video_path);
         body.uploadId = upload.uploadId;
         duration = upload.probe ? upload.probe.duration : null;
      }
      const preview = await fuzzer.previewPlan(plan, duration);
      const job = await fuzzer.createJob(body);
      return ok({
         job_id: job.id,
         status: job.status,
         queue_position: job.queuePosition,
         video_seconds: duration,
         trials: preview.trials,
         estimated_seconds: preview.estimate,
         next: 'Call fuzzer_get_job with this job_id to see the progress. Do not call it more than one time each minute.',
      });
   }));

   server.registerTool('fuzzer_get_job', {
      title: 'Read a Ghostyle Fuzzer job',
      description: 'Returns the state of a job: status (queued, running, done, failed, cancelled), percent and seconds left. When there are results, also returns the clean poses, the mean scores of each recipe and the best Ghostyles with their scores. Partial results are available while the job runs. Call reference with the topic "numbers" for the meaning of the scores.',
      inputSchema: z.object({
         job_id: z.string().describe('Identifier of the job.'),
         top: z.number().int().min(1).max(30).optional().describe('How many of the best Ghostyles to list. Default 5.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async ({ job_id: jobId, top }) => {
      const job = await fuzzer.getJob(jobId);
      const out = summariseJob(job, { top: top || 5, reportUrl: job.summary ? fuzzer.reportUrl(job) : null });
      if (job.status === 'failed') out.next = 'Call fuzzer_job_log to read the cause. If the step "Pose atlas" failed, the video is the cause: call reference with the topic "video".';
      return ok(out);
   }));

   server.registerTool('fuzzer_list_jobs', {
      title: 'List Ghostyle Fuzzer jobs',
      description: 'Lists the jobs on this computer, newest first, with their status and their best escape percent.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async () => {
      const { jobs, running } = await fuzzer.listJobs();
      return ok({
         job_running_now: running,
         jobs: jobs.map((job) => ({
            job_id: job.id,
            label: job.label || null,
            status: job.status,
            percent: job.percent,
            created: job.createdAt,
            video: job.video ? job.video.original || job.video.name : null,
            preset: job.preset || null,
            best: job.headline ? { seed: job.headline.seed, ...readableScores(job.headline.scores) } : null,
         })),
      });
   }));

   server.registerTool('fuzzer_get_ghostyle', {
      title: 'Read one Ghostyle of a job',
      description: 'Returns one Ghostyle that a job made: its scores, the result on each pose, and an image of the Ghostyle on the face. Select it by rank (1 is the best) or by seed. The image shows the face of the person in the video and goes to the model that you use.',
      inputSchema: z.object({
         job_id: z.string().describe('Identifier of the job.'),
         rank: z.number().int().min(1).optional().describe('Position in the list of fuzzer_get_job. Default 1.'),
         seed: z.number().int().optional().describe('Seed of the Ghostyle. Use it in place of rank.'),
         image: z.enum(['front', 'all_poses', 'none']).optional().describe('front: the frontal frame with the Ghostyle (default). all_poses: one sheet with each head pose and its result. none: no image.'),
         include_source: z.boolean().optional().describe('Also return the JSON file of the Ghostyle. Default false: the file is some kilobytes of mesh points.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async (args) => {
      const job = await fuzzer.getJob(args.job_id);
      const { item, rank } = pickGhostyle(job, args);
      const out = {
         job_id: job.id,
         rank,
         seed: item.seed,
         recipe_id: item.recipeId,
         ...readableScores(item.scores),
         coverage_percent: Math.round(item.coverage * 1000) / 10,
         colours: item.palette || [],
         match_threshold: job.summary.threshold,
         files: {
            ghostyle: fuzzer.fileUrl(job, item.files.ghostyle),
            front_image: fuzzer.fileUrl(job, item.files.image),
            all_poses_image: fuzzer.fileUrl(job, item.files.sheet),
            report: fuzzer.reportUrl(job),
         },
      };
      const profile = await fuzzer.jobFile(job, item.files.csv, { maxBytes: 256 * 1024 });
      out.result_for_each_pose_csv = profile.toString('utf8');
      if (args.include_source) out.source = (await fuzzer.jobFile(job, item.files.ghostyle, { maxBytes: 256 * 1024 })).toString('utf8');
      const extra = [];
      const which = args.image || 'front';
      if (which !== 'none') {
         const image = await fuzzer.jobFile(job, which === 'front' ? item.files.image : item.files.sheet);
         extra.push({ type: 'image', data: image.toString('base64'), mimeType: 'image/jpeg' });
      }
      return ok(out, extra);
   }));

   server.registerTool('fuzzer_save_ghostyle', {
      title: 'Save one Ghostyle as a file',
      description: 'Writes one Ghostyle of a job to the folder for saved Ghostyles on this computer: the .json file and the image of the frontal frame. Returns the paths. The user can then open the .json file in the Ghostyle Editor.',
      inputSchema: z.object({
         job_id: z.string().describe('Identifier of the job.'),
         rank: z.number().int().min(1).optional().describe('Position in the list of fuzzer_get_job. Default 1.'),
         seed: z.number().int().optional().describe('Seed of the Ghostyle. Use it in place of rank.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
   }, guarded(async (args) => {
      const job = await fuzzer.getJob(args.job_id);
      const { item, rank } = pickGhostyle(job, args);
      const source = await fuzzer.jobFile(job, item.files.ghostyle, { maxBytes: 256 * 1024 });
      const image = await fuzzer.jobFile(job, item.files.image);
      // The file name is the id. Two recipes of a job can give the same id: each one has its folder.
      const id = path.basename(item.files.ghostyle, '.json');
      const [ghostylePath, imagePath] = fuzzer.saveFiles([job.id, `${item.recipeId}-${item.seed}`], [
         { name: `${id}.json`, buffer: source },
         { name: `${id}.jpg`, buffer: image },
      ]);
      return ok({
         rank,
         seed: item.seed,
         ghostyle_file: ghostylePath,
         image_file: imagePath,
         how_to_try_it: 'Open https://ghostmaxxing.vecna.eu/ghostyle-player.html on a desktop browser. Select "Show JSON". Replace the text with the text of the .json file. Select "Reload".',
      });
   }));

   server.registerTool('fuzzer_cancel_job', {
      title: 'Stop a Ghostyle Fuzzer job',
      description: 'Stops a job that is queued or running. The fuzzer completes the current trial and keeps the results. Call it only when the user asks.',
      inputSchema: z.object({ job_id: z.string().describe('Identifier of the job.') }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
   }, guarded(async ({ job_id: jobId }) => {
      const job = await fuzzer.cancelJob(jobId);
      return ok({ job_id: job.id, status: job.status });
   }));

   server.registerTool('fuzzer_job_log', {
      title: 'Read the log of a job',
      description: 'Returns the last lines of the log of a job. Use it when a job failed or does not progress.',
      inputSchema: z.object({
         job_id: z.string().describe('Identifier of the job.'),
         characters: z.number().int().min(200).max(60000).optional().describe('How many characters from the end. Default 4000.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async ({ job_id: jobId, characters }) => {
      const log = await fuzzer.jobLog(jobId, characters || 4000);
      return ok(log.text || '(the log is empty)');
   }));

   // ----- Public Ghostmaxxing server, read only -----------------------------

   server.registerTool('catalogue_list_ghostyles', {
      title: 'List published Ghostyles',
      description: 'Lists the Ghostyles that the Ghostmaxxing project published, from the public server. Returns their identifier, the tool that made them (and the Ghostyle they come from, if any), their scores, and a cursor for the next page.',
      inputSchema: z.object({
         limit: z.number().int().min(1).max(50).optional().describe('How many entries. Default 20.'),
         cursor: z.string().optional().describe('The next_cursor of the page before.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
   }, guarded(async ({ limit, cursor }) => ok(await catalogue.listGhostyles({ limit: limit || 20, cursor }))));

   server.registerTool('catalogue_get_ghostyle', {
      title: 'Read one published Ghostyle',
      description: 'Returns one published Ghostyle from the public server: its data and, if you ask, its JSON file.',
      inputSchema: z.object({
         id: z.string().describe('Identifier of the Ghostyle.'),
         include_source: z.boolean().optional().describe('Also return the JSON file. Default false.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
   }, guarded(async ({ id, include_source: includeSource }) => {
      const entry = await catalogue.getGhostyle(id);
      const out = { ...entry };
      if (includeSource) out.source = await catalogue.ghostyleSource(entry);
      return ok(out);
   }));

   server.registerTool('research_list_results', {
      title: 'List Public Research results',
      description: 'Lists the summaries that users of the Ghostyle Fuzzer published to Public Research. A summary has settings and scores, and no images. Use it to see which recipes worked for other faces.',
      inputSchema: z.object({
         limit: z.number().int().min(1).max(50).optional().describe('How many entries. Default 10.'),
         before: z.string().optional().describe('Identifier of the last entry of the page before.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
   }, guarded(async ({ limit, before }) => ok(await catalogue.listResearch({ limit: limit || 10, before }))));

   server.registerTool('research_get_result', {
      title: 'Read one Public Research result',
      description: 'Returns one published summary of a Ghostyle Fuzzer job, with the scores of each recipe.',
      inputSchema: z.object({ id: z.string().describe('Identifier of the submission.') }),
      annotations: { readOnlyHint: true, openWorldHint: true },
   }, guarded(async ({ id }) => ok(await catalogue.getResearch(id))));

   // ----- Fixed texts ---------------------------------------------------------

   server.registerTool('reference', {
      title: 'Ghostmaxxing reference',
      description: 'Returns a fixed text. numbers: the meaning of each score. limits: why a result is not a guarantee. video: how to record the video. names: the Ghostmaxxing tools and how to open a Ghostyle. Call it before you explain a result.',
      inputSchema: z.object({ topic: z.enum(['numbers', 'limits', 'video', 'names']) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
   }, guarded(async ({ topic }) => ok(TOPICS[topic])));

   server.registerPrompt('find_ghostyle', {
      title: 'Find a Ghostyle for a video',
      description: 'The usual task: run the Ghostyle Fuzzer on one video and select a Ghostyle.',
      argsSchema: z.object({ video_path: z.string().optional().describe('Absolute path of the video.') }),
   }, ({ video_path: videoPath }) => ({
      messages: [{ role: 'user', content: { type: 'text', text: findGhostylePrompt(videoPath) } }],
   }));

   return server;
}
