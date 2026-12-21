#!/usr/bin/env node
/**
 * Checks Ghostyle files against the format in lab-js/ghostyle-format.mjs.
 *
 *   node scripts-dev/validate-ghostyle.mjs <file.json> [...]   check the files
 *   node scripts-dev/validate-ghostyle.mjs --all               check ghostyles/ and ghostyles.json
 *
 * With --all the script also checks the list: each entry has a file, each
 * file has an entry, the ids are unique and each file name is its id.
 * The exit code is 1 when there is an error.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GHOSTYLE_EXTENSION, parseGhostyle } from '../lab-js/ghostyle-format.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Checks one file. Returns the Ghostyle, or null after it prints the errors. */
function checkFile(file) {
   const relative = path.relative(process.cwd(), file) || file;
   let ghostyle;
   try {
      ghostyle = parseGhostyle(fs.readFileSync(file, 'utf8'));
   } catch (error) {
      console.log(`✗ ${relative}: ${error.code === 'ENOENT' ? 'file not found' : error.message}`);
      for (const message of error.errors?.slice(1) ?? []) console.log(`  ${message}`);
      return null;
   }
   if (path.basename(file) !== `${ghostyle.id}${GHOSTYLE_EXTENSION}`) {
      console.log(`✗ ${relative}: the file name must be ${ghostyle.id}${GHOSTYLE_EXTENSION}`);
      return null;
   }
   console.log(`✓ ${relative}`);
   return ghostyle;
}

/** Checks ghostyles/ and the list in ghostyles.json. Returns the number of errors. */
function checkAll() {
   let errors = 0;
   const folder = path.join(ROOT, 'ghostyles');
   const files = fs.readdirSync(folder).filter(name => name !== 'FOLDER-DESCRIPTION.md').sort();
   const ids = new Set();
   for (const name of files) {
      if (!name.endsWith(GHOSTYLE_EXTENSION)) {
         console.log(`✗ ghostyles/${name}: a Ghostyle is a ${GHOSTYLE_EXTENSION} file`);
         errors += 1;
         continue;
      }
      const ghostyle = checkFile(path.join(folder, name));
      if (!ghostyle) errors += 1;
      else ids.add(ghostyle.id);
   }
   const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'ghostyles.json'), 'utf8'));
   const listed = new Set();
   for (const entry of list) {
      const expected = `ghostyles/${entry.id}${GHOSTYLE_EXTENSION}`;
      if (listed.has(entry.id)) {
         console.log(`✗ ghostyles.json: the id ${entry.id} is in the list more than one time`);
         errors += 1;
      }
      listed.add(entry.id);
      if (entry.url !== expected || !ids.has(entry.id)) {
         console.log(`✗ ghostyles.json: the entry ${entry.id} must point to ${expected}, a valid file`);
         errors += 1;
      }
   }
   for (const id of ids) {
      if (!listed.has(id)) {
         console.log(`✗ ghostyles.json: ghostyles/${id}${GHOSTYLE_EXTENSION} is not in the list`);
         errors += 1;
      }
   }
   return errors;
}

const args = process.argv.slice(2);
if (!args.length) {
   console.log('Use: npm run validate:ghostyle -- <file.json> [...], or npm run validate:ghostyles');
   process.exit(1);
}
const errors = args[0] === '--all'
   ? checkAll()
   : args.map(file => (checkFile(path.resolve(process.cwd(), file)) ? 0 : 1)).reduce((a, b) => a + b, 0);
process.exit(errors ? 1 : 0);
