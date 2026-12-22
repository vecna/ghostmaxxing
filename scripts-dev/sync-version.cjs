#!/usr/bin/env node
/**
 * One version for the full package: package.json has it, this script copies it.
 *
 * `npm version <patch|minor|major|x.y.z>` changes package.json and
 * package-lock.json. Then it runs the "version" script of package.json, which
 * is this file with --release, and makes the commit and the tag v<x.y.z>.
 * The Docker image takes its version from that tag.
 *
 * Usage:
 *   npm version patch                     1.5.0 -> 1.5.1, commit and tag
 *   npm version minor                     1.5.0 -> 1.6.0, commit and tag
 *   npm version patch --no-git-tag-version   change the files only
 *   npm run version:sync                  copy the version of package.json
 *   npm run validate:version              change nothing; exit 1 on a difference
 *
 * A new file with the version must be in TARGETS. A script must not have a
 * version of its own: --check refuses one. These are not the version of the
 * package, thus they are not here: the consent versions, the schema versions,
 * the versions of a face set, BAND_GEOMETRY_VERSION, and the tool strings in
 * results that are already measured.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const V = '\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Each place that has the version: the text before it, the text after it, and how many times. */
const TARGETS = [
   { file: 'package-lock.json', before: '"name": "ghostmaxxing",\\s+"version": "', after: '"', count: 2 },
   { file: 'lab-js/version.mjs', before: "APP_VERSION = '", after: "'" },
   { file: 'index.html', before: '"softwareVersion": "', after: '"' },
   { file: 'jsdoc.clean.json', before: 'Ghostmaxxing v', after: '<' },
   { file: 'web-files/CITATION.cff', before: '\\nversion: ', after: '\\n' },
   { file: 'translations/ghostmaxxing.pot', before: 'Project-Id-Version: Ghostmaxxing ', after: '\\\\n' },
   { file: 'extension/manifest.json', before: '"manifest_version": 3,[^}]*?"version": "', after: '"' },
   { file: 'agent/package.json', before: '"name": "ghostmaxxing-mcp",\\s+"version": "', after: '"' },
   { file: 'agent/package-lock.json', before: '"name": "ghostmaxxing-mcp",\\s+"version": "', after: '"', count: 2 },
   { file: 'agent/server.json', before: '"version": "', after: '"', count: 2 },
   { file: 'visual-styleguide.html', before: '(?:Version|VERSION|<title>Visual styleguide) ', after: '(?= ·|<)', count: 3 },
   { file: 'research-false-positives.html', before: 'research · version ', after: '<' },
];
/** Folders where a version constant of its own is an error, and the files that can have one. */
const SOURCE = ['scripts-dev', 'lab-js', 'extension', 'agent/src'];
const OWN_VERSION = new RegExp(`\\b[A-Z_]*VERSION\\s*=\\s*['"]${V}['"]`);
const ALLOWED = new Set(['lab-js/version.mjs']);

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const packageVersion = () => JSON.parse(read('package.json')).version;
const pattern = (target) => new RegExp(`(${target.before})(${V})(${target.after})`, 'g');

function sourceFiles(folder) {
   return fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
      const file = `${folder}/${entry.name}`;
      if (entry.isDirectory()) return ['node_modules', 'vendor', 'lib'].includes(entry.name) ? [] : sourceFiles(file);
      return /\.(?:c?js|mjs|py)$/.test(entry.name) ? [file] : [];
   });
}

/** @returns {string[]} One line for each place that does not agree with package.json. */
function check(version = packageVersion()) {
   const problems = [];
   for (const target of TARGETS) {
      const found = [...read(target.file).matchAll(pattern(target))].map((match) => match[2]);
      const count = target.count || 1;
      if (found.length !== count) problems.push(`${target.file}: ${found.length} version(s) found, ${count} expected`);
      for (const value of found) if (value !== version) problems.push(`${target.file}: ${value}, not ${version}`);
   }
   for (const file of SOURCE.flatMap(sourceFiles)) {
      const own = ALLOWED.has(file) ? null : OWN_VERSION.exec(read(file));
      if (own) problems.push(`${file}: "${own[0]}" is a version of its own; read package.json or lab-js/version.mjs`);
   }
   return problems;
}

/** @returns {string[]} The files that changed. */
function write(version = packageVersion()) {
   return TARGETS.filter((target) => {
      const before = read(target.file);
      const after = before.replace(pattern(target), (_, head, old, tail) => head + version + tail);
      if (after !== before) fs.writeFileSync(path.join(ROOT, target.file), after);
      return after !== before;
   }).map((target) => target.file);
}

/** Gives the "Unreleased" part of the changelog the version and the date. */
function releaseChangelog(text, version, date = new Date()) {
   if (!/^## Unreleased$/m.test(text)) return text;
   return text.replace(/^## Unreleased$/m, `## ${version} (${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()})`);
}

function main(argv) {
   const [action = '--check'] = argv;
   const version = packageVersion();
   if (action === '--write' || action === '--release') {
      const changed = write(version);
      if (action === '--release') {
         const before = read('CHANGELOG.md');
         const after = releaseChangelog(before, version);
         if (after !== before) { fs.writeFileSync(path.join(ROOT, 'CHANGELOG.md'), after); changed.push('CHANGELOG.md'); }
         else console.warn('CHANGELOG.md has no "## Unreleased" part: the release has no notes.');
         // npm makes the commit from the index.
         if (changed.length) execFileSync('git', ['add', '--', ...changed], { cwd: ROOT, stdio: 'inherit' });
      }
      console.log(`Version ${version}: ${changed.length ? changed.join(', ') : 'all files agree'}`);
   } else if (action !== '--check') {
      console.error('Usage: node scripts-dev/sync-version.cjs [--check|--write|--release]');
      process.exit(2);
   }
   const problems = check(version);
   if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
   if (action === '--check') console.log(`Version ${version} is the same in ${TARGETS.length + 1} files.`);
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { TARGETS, check, releaseChangelog };
