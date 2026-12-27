#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TARGET = path.resolve(
  process.env.GSTMXX_CLIENT_BUILD_DIR || path.join(ROOT, '..', 'gstmxx-backend', 'client-interface')
);
const KEEP_FILE = '.keep';
const WEB_FILES_DIR = path.join(ROOT, 'web-files');

// Chosen to match runtime/webroot needs while keeping source and tests out.
const COPY_DIRS = [
  'images',
  'styles',
  'lab-js',
  'pages-js',
  'projects',
  'references',
  'ghostyles',
  'docs',
  'data',
  'codemap',
  'coverage',
  'slides',
];

const COPY_FILES = [
  'ghostyles.json',
  'index.html',
  'about.html',
  'lab.html',
  'ghostyle-player.html',
  'ghostyle-transfer.html',
  'realtime.html',
  'loader.html',
  'fediverse.html',
];

const COPY_WEB_FILES = [
  'CITATION.cff',
  'llms.txt',
  'manifest.webmanifest',
  'robots.txt',
  'sitemap.xml',
  'apple-touch-icon.png',
  'favicon.ico',
];

function cleanTargetDir(targetDir) {
  if (targetDir === path.parse(targetDir).root || targetDir === ROOT) {
    throw new Error(`Refusing to clear unsafe client build target: ${targetDir}`);
  }
  fs.mkdirSync(targetDir, { recursive: true });

  for (const entry of fs.readdirSync(targetDir)) {
    fs.rmSync(path.join(targetDir, entry), { recursive: true, force: true });
  }

  fs.writeFileSync(path.join(targetDir, KEEP_FILE), '\n', 'utf8');
}

function copyEntry(relPath, options = {}) {
  const fromBase = options.fromBase || ROOT;
  const toRelPath = options.toRelPath || relPath;
  const from = path.join(fromBase, relPath);
  const to = path.join(TARGET, toRelPath);

  if (!fs.existsSync(from)) {
    console.warn(`[install] skip missing: ${relPath}`);
    return;
  }

  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(from, to, { recursive: true });
    console.log(`[install] copied dir: ${relPath} -> ${toRelPath}`);
    return;
  }

  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  console.log(`[install] copied file: ${relPath} -> ${toRelPath}`);
}

function copyTopLevelHtmlFiles() {
  const htmlFiles = fs
    .readdirSync(ROOT)
    .filter((name) => name.toLowerCase().endsWith('.html'))
    .sort();

  for (const fileName of htmlFiles) {
    copyEntry(fileName);
  }
}

function main() {
  cleanTargetDir(TARGET);
  console.log(`[install] target cleaned and initialized: ${TARGET}`);

  copyTopLevelHtmlFiles();

  for (const relPath of COPY_FILES) copyEntry(relPath);
  for (const relPath of COPY_WEB_FILES) copyEntry(relPath, { fromBase: WEB_FILES_DIR });
  for (const relPath of COPY_DIRS) copyEntry(relPath);

  copyEntry('security.txt', { fromBase: WEB_FILES_DIR, toRelPath: path.join('.well-known', 'security.txt') });

  console.log('[install] completed.');
}

main();
