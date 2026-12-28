/**
 * Tests of the MCP server with a false Ghostyle Fuzzer and a false public
 * server. They check the list of tools, the checks on the arguments, and the
 * form of the results. They do not run a real job.
 *
 *   npm test        (in agent/)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { createServer } from '../src/server.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gstmxx-agent-'));
const video = path.join(tmp, 'face.mp4');
fs.writeFileSync(video, Buffer.alloc(2048, 7));

const summary = {
   threshold: 0.6,
   atlas: { imprints: 9, yaw: [-18, 16], pitch: [-19, 9], noiseFloor: { median: 0.28, p90: 0.47 }, unrecognisedBins: 0 },
   recipes: [{ recipeId: 'three-bands-aaaa', trials: 2, complete: 2, escape: 0.3889, lostRate: 0.3333, descriptorEscape: 0.0556, coverage: 0.143 }],
   materialised: [
      { recipeId: 'three-bands-aaaa', seed: 1000, pruned: false, scores: { escapeRate: 0.5556, lostRate: 0.4444, descriptorEscape: 0.1111, worstCase: 0.248, medianMargin: 0.0029, lost: 4, imprints: 9 }, coverage: 0.131, palette: ['#87ff5f'], files: { image: 'runs/a-1000/anchor-overlay.jpg', ghostyle: 'runs/a-1000/fuzz-three-bands-1000.json', csv: 'runs/a-1000/evasion-profile.csv', sheet: 'runs/a-1000/poses-overlay.jpg' } },
      { recipeId: 'three-bands-aaaa', seed: 1001, pruned: false, scores: { escapeRate: 0.2222, lostRate: 0.2222, descriptorEscape: 0, worstCase: 0.2812, medianMargin: -0.0411, lost: 2, imprints: 9 }, coverage: 0.155, palette: ['#4e4e4e'], files: { image: 'runs/a-1001/anchor-overlay.jpg', ghostyle: 'runs/a-1001/fuzz-three-bands-1001.json', csv: 'runs/a-1001/evasion-profile.csv', sheet: 'runs/a-1001/poses-overlay.jpg' } },
   ],
};
const doneJob = { id: 'job-done', label: 'probe', status: 'done', percent: 100, etaSeconds: 0, stepIndex: 2, steps: [], error: null, preset: 'custom', video: { original: 'face.mp4', probe: { duration: 30 } }, atlasDirName: 'atlas_x', plan: { atlas: { bin: 15 }, cells: [] }, summary, headline: { seed: 1000, scores: summary.materialised[0].scores } };
const requests = [];
let fuzzer; let api; let client;

function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }
function readBody(req) { return new Promise((resolve) => { const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => resolve(Buffer.concat(chunks))); }); }

before(async () => {
   fuzzer = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://x');
      const body = await readBody(req);
      requests.push({ method: req.method, path: url.pathname, query: url.search, header: req.headers['x-localfuzzer'], body });
      if (req.method !== 'GET' && req.headers['x-localfuzzer'] !== '1') return json(res, 403, { error: 'missing X-Localfuzzer header' });
      if (url.pathname === '/api/info') return json(res, 200, { version: '1.3.0', tool: 'ghostyle-fuzz 1.2.0', cpus: 2, warnings: [], running: null, zones: ['forehead', 'eyes', 'nose-cheeks', 'mouth-chin'], recipes: { 'three-bands.json': { name: 'three-bands' }, 'lines.json': { name: 'lines' } }, presets: { quick: { description: 'quick', plan: { preset: 'quick', atlas: { bin: 15 }, cells: [{ name: 'a', recipe: 'three-bands.json', trials: 30 }] } } } });
      if (url.pathname === '/api/preview') { const plan = JSON.parse(body).plan; if (plan.cells.some((c) => c.trials > 400)) return json(res, 400, { error: 'invalid plan', errors: ['cell 1: too many trials'] }); return json(res, 200, { plan, trials: plan.cells.reduce((s, c) => s + c.trials, 0), estimate: { low: 1, typical: 2, high: 3 }, commands: [] }); }
      if (url.pathname === '/api/upload') return json(res, 200, { uploadId: 'up1.mp4', name: url.searchParams.get('name'), size: body.length, probe: { duration: 31.5 } });
      if (url.pathname === '/api/jobs' && req.method === 'GET') return json(res, 200, { jobs: [doneJob], running: null });
      if (url.pathname === '/api/jobs' && req.method === 'POST') return json(res, 201, { id: 'job-new', status: 'queued', queuePosition: 1, etaSeconds: 400 });
      if (url.pathname === '/api/jobs/job-done') return json(res, 200, doneJob);
      if (url.pathname === '/api/jobs/job-done/cancel') return json(res, 409, { error: 'the job is done' });
      if (url.pathname === '/api/jobs/job-done/log') return json(res, 200, { text: 'last line of the log' });
      if (url.pathname.startsWith('/jobs/job-done/files/atlas_x/')) {
         if (url.pathname.endsWith('.csv')) { res.writeHead(200); return res.end('pose,detected,dAtlas\n1,1,0.25\n'); }
         if (url.pathname.endsWith('.json')) { res.writeHead(200); return res.end('{"format":"ghostyle/1","id":"fuzz-three-bands-1000","shapes":[]}\n'); }
         res.writeHead(200); return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
      }
      return json(res, 404, { error: 'no such job' });
   }).listen(0, '127.0.0.1');
   api = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/api/ghostyles') return json(res, 200, { items: [{ id: 'fuzz-three-bands-1000', generator: { tool: 'ghostyle-fuzz' }, url: '/api/ghostyles/fuzz-three-bands-1000/ghostyle.json' }], next_cursor: null });
      if (url.pathname === '/api/ghostyles/fuzz-three-bands-1000') return json(res, 200, { id: 'fuzz-three-bands-1000', generator: { tool: 'ghostyle-fuzz' }, url: '/api/ghostyles/fuzz-three-bands-1000/ghostyle.json' });
      if (url.pathname === '/api/ghostyles/elsewhere') return json(res, 200, { id: 'elsewhere', url: 'https://example.org/x.json' });
      if (url.pathname === '/api/ghostyles/fuzz-three-bands-1000/ghostyle.json') return json(res, 200, { format: 'ghostyle/1', id: 'fuzz-three-bands-1000', shapes: [] });
      if (url.pathname === '/api/fuzzer-results') return json(res, 200, { ok: true, submissions: [] });
      return json(res, 404, { error: 'not_found' });
   }).listen(0, '127.0.0.1');
   await Promise.all([new Promise((r) => fuzzer.once('listening', r)), new Promise((r) => api.once('listening', r))]);
   const server = createServer({
      fuzzer: { baseUrl: `http://127.0.0.1:${fuzzer.address().port}`, videoDir: tmp, outputDir: path.join(tmp, 'out') },
      catalogue: { baseUrl: `http://127.0.0.1:${api.address().port}` },
   });
   const [a, b] = InMemoryTransport.createLinkedPair();
   await server.connect(a);
   client = new Client({ name: 'test', version: '0.0.0' });
   await client.connect(b);
});

after(async () => {
   await client.close();
   fuzzer.close(); api.close();
   fs.rmSync(tmp, { recursive: true, force: true });
});

const call = async (name, args = {}) => {
   const result = await client.callTool({ name, arguments: args });
   const textBlock = result.content.find((c) => c.type === 'text');
   let data = textBlock.text;
   try { data = JSON.parse(textBlock.text); } catch { /* plain text */ }
   return { result, data, error: Boolean(result.isError) };
};

test('lists the tools and the prompt', async () => {
   const { tools } = await client.listTools();
   assert.deepEqual(tools.map((t) => t.name).sort(), ['catalogue_get_ghostyle', 'catalogue_list_ghostyles', 'fuzzer_cancel_job', 'fuzzer_get_ghostyle', 'fuzzer_get_job', 'fuzzer_job_log', 'fuzzer_list_jobs', 'fuzzer_save_ghostyle', 'fuzzer_start_job', 'fuzzer_status', 'reference', 'research_get_result', 'research_list_results']);
   for (const tool of tools) assert.ok(tool.description.length > 40, `${tool.name} has a description`);
   const { prompts } = await client.listPrompts();
   assert.equal(prompts[0].name, 'find_ghostyle');
   const prompt = await client.getPrompt({ name: 'find_ghostyle', arguments: { video_path: video } });
   assert.match(prompt.messages[0].content.text, /agreed to this test/);
});

test('reads the fuzzer status', async () => {
   const { data } = await call('fuzzer_status');
   assert.equal(data.running, true);
   assert.equal(data.presets.quick.trials, 30);
});

test('summarises a job with readable scores', async () => {
   const { data } = await call('fuzzer_get_job', { job_id: 'job-done', top: 1 });
   assert.equal(data.status, 'done');
   assert.equal(data.match_threshold, 0.6);
   assert.equal(data.atlas.clean_poses, 9);
   assert.equal(data.ghostyles.length, 1);
   assert.equal(data.ghostyles[0].escape_percent, 55.6);
   assert.equal(data.ghostyles[0].lost_percent, 44.4);
   assert.equal(data.ghostyles_available, 2);
});

test('returns one Ghostyle with its image', async () => {
   const { result, data } = await call('fuzzer_get_ghostyle', { job_id: 'job-done', seed: 1001 });
   assert.equal(data.rank, 2);
   assert.match(data.result_for_each_pose_csv, /dAtlas/);
   assert.equal(data.source, undefined);
   const image = result.content.find((c) => c.type === 'image');
   assert.equal(image.mimeType, 'image/jpeg');
   const none = await call('fuzzer_get_ghostyle', { job_id: 'job-done', image: 'none', include_source: true });
   assert.equal(none.result.content.filter((c) => c.type === 'image').length, 0);
   assert.match(none.data.source, /"format":"ghostyle\/1"/);
   const missing = await call('fuzzer_get_ghostyle', { job_id: 'job-done', rank: 7 });
   assert.equal(missing.error, true);
});

test('saves a Ghostyle below the output folder only', async () => {
   const { data } = await call('fuzzer_save_ghostyle', { job_id: 'job-done' });
   assert.ok(data.ghostyle_file.startsWith(path.join(tmp, 'out')));
   // The file name is the id of the Ghostyle.
   assert.equal(data.ghostyle_file, path.join(tmp, 'out', 'job-done', 'three-bands-aaaa-1000', 'fuzz-three-bands-1000.json'));
   assert.equal(path.basename(data.ghostyle_file, '.json'), JSON.parse(fs.readFileSync(data.ghostyle_file, 'utf8')).id);
   assert.match(fs.readFileSync(data.ghostyle_file, 'utf8'), /"format":"ghostyle\/1"/);
   assert.ok(fs.existsSync(data.image_file));
});

test('starts a job from a preset: checks the plan, copies the video, sends the header', async () => {
   requests.length = 0;
   const { data, error } = await call('fuzzer_start_job', { video_path: video, preset: 'quick', label: 'x' });
   assert.equal(error, false);
   assert.equal(data.job_id, 'job-new');
   assert.deepEqual(data.estimated_seconds, { low: 1, typical: 2, high: 3 });
   const order = requests.filter((r) => r.method !== 'GET').map((r) => r.path);
   assert.deepEqual(order, ['/api/preview', '/api/upload', '/api/preview', '/api/jobs']);
   assert.ok(requests.filter((r) => r.method !== 'GET').every((r) => r.header === '1'));
   assert.equal(requests.find((r) => r.path === '/api/upload').body.length, 2048);
   assert.equal(JSON.parse(requests.at(-1).body).uploadId, 'up1.mp4');
});

test('starts a job from cells and an earlier job, with the same atlas settings', async () => {
   requests.length = 0;
   const { data } = await call('fuzzer_start_job', { from_job: 'job-done', cells: [{ recipe: 'three-bands', trials: 2, color: 'white', zones: ['eyes'], no_overlap: true }, { recipe: 'lines', trials: 2, count: 6, length_cm: 5, opacity: 0.9, palette: 'any-colour' }] });
   assert.equal(data.job_id, 'job-new');
   const sent = JSON.parse(requests.at(-1).body);
   assert.equal(sent.fromJob, 'job-done');
   assert.deepEqual(sent.plan.atlas, { bin: 15 });
   assert.deepEqual(sent.plan.cells[0], { name: 'cell-1', recipe: 'three-bands.json', trials: 2, zones: ['eyes'], noOverlap: true, color: 'white', paired: false });
   assert.deepEqual(sent.plan.cells[1], { name: 'cell-2', recipe: 'lines.json', trials: 2, count: 6, lengthCm: 5, opacity: 0.9, palette: 'any-colour' });
   assert.equal(requests.some((r) => r.path === '/api/upload'), false);
});

test('refuses bad arguments and copies no video then', async () => {
   requests.length = 0;
   assert.equal((await call('fuzzer_start_job', { preset: 'quick' })).error, true);
   assert.equal((await call('fuzzer_start_job', { video_path: video, from_job: 'job-done', preset: 'quick' })).error, true);
   assert.equal((await call('fuzzer_start_job', { video_path: video })).error, true);
   assert.equal((await call('fuzzer_start_job', { video_path: 'face.mp4', preset: 'quick' })).error, true);
   assert.equal((await call('fuzzer_start_job', { video_path: '/etc/hosts', preset: 'quick' })).error, true);
   assert.equal((await call('fuzzer_start_job', { video_path: video, cells: [{ recipe: 'none', trials: 1 }] })).error, true);
   const invalid = await call('fuzzer_start_job', { video_path: video, cells: [{ recipe: 'three-bands', trials: 450 }] });
   assert.equal(invalid.error, true);
   assert.match(invalid.data, /too many trials/);
   assert.equal(requests.some((r) => r.path === '/api/upload' || (r.path === '/api/jobs' && r.method === 'POST')), false);
});

test('accepts a video from the permitted folder only', async () => {
   const outside = path.join(os.tmpdir(), `gstmxx-outside-${process.pid}.mp4`);
   fs.writeFileSync(outside, 'x');
   try {
      const { error, data } = await call('fuzzer_start_job', { video_path: outside, preset: 'quick' });
      assert.equal(error, true);
      assert.match(data, /accepts videos from/);
   } finally { fs.rmSync(outside, { force: true }); }
});

test('gives the cause when the fuzzer answers an error', async () => {
   const cancel = await call('fuzzer_cancel_job', { job_id: 'job-done' });
   assert.equal(cancel.error, true);
   assert.match(cancel.data, /the job is done/);
   const unknown = await call('fuzzer_get_job', { job_id: 'nope' });
   assert.match(unknown.data, /no such job/);
   assert.equal((await call('fuzzer_job_log', { job_id: 'job-done' })).data, 'last line of the log');
});

test('tells how to start the fuzzer when it does not answer', async () => {
   const server = createServer({ fuzzer: { baseUrl: 'http://127.0.0.1:9' }, catalogue: { baseUrl: 'http://127.0.0.1:9' } });
   const [a, b] = InMemoryTransport.createLinkedPair();
   await server.connect(a);
   const other = new Client({ name: 'test-2', version: '0.0.0' });
   await other.connect(b);
   const result = await other.callTool({ name: 'fuzzer_status', arguments: {} });
   assert.equal(result.isError, true);
   assert.match(result.content[0].text, /docker run/);
   await other.close();
});

test('reads the public catalogue and refuses a file on a different server', async () => {
   const list = await call('catalogue_list_ghostyles');
   assert.equal(list.data.items[0].id, 'fuzz-three-bands-1000');
   const one = await call('catalogue_get_ghostyle', { id: 'fuzz-three-bands-1000', include_source: true });
   assert.match(one.data.source, /"format":"ghostyle\/1"/);
   const foreign = await call('catalogue_get_ghostyle', { id: 'elsewhere', include_source: true });
   assert.equal(foreign.error, true);
   assert.equal((await call('catalogue_get_ghostyle', { id: 'missing' })).error, true);
   assert.equal((await call('research_list_results')).data.ok, true);
});

test('returns the reference texts', async () => {
   for (const topic of ['numbers', 'limits', 'video', 'names']) {
      const { data, error } = await call('reference', { topic });
      assert.equal(error, false);
      assert.ok(data.length > 200, topic);
   }
   assert.match((await call('reference', { topic: 'limits' })).data, /not a guarantee/);
});
