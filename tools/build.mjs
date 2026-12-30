// Build a deployable copy of the add-in.
//   node tools/build.mjs https://your-host.example/ergopets
// Copies src/ to dist/ and writes dist/manifest.xml pointing at that address.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Write a manifest for `base` to `file` (default: manifest.xml in the repo root). */
export function writeManifest(base, file = path.join(ROOT, 'manifest.xml')) {
  if (!/^https:\/\/[^\s"<>]+$/.test(base)) throw new Error('The manifest needs an https:// address');
  const xml = fs.readFileSync(path.join(ROOT, 'manifest.template.xml'), 'utf8').replaceAll('{{BASE}}', base.replace(/\/+$/, ''));
  fs.writeFileSync(file, xml);
  return file;
}

const OFFICE_SCRIPT = /^\s*<script src="https:\/\/officeapis\.public\.onecdn\.static\.microsoft\/1\/office\.js"><\/script>\r?\n/m;

/** Build the Google Sheets pane HTML from taskpane.html: same app, no Office.js. */
export function sheetsPaneHtml(html) {
  if (!OFFICE_SCRIPT.test(html)) throw new Error('Expected office.js script tag in taskpane.html');
  return html.replace('<html lang="en">', '<html lang="en" data-host="sheets">').replace(OFFICE_SCRIPT, '');
}

/** Build the Google Sheets badge popup HTML from badge.html: no Office.js. */
export function sheetsBadgeHtml(html) {
  if (!OFFICE_SCRIPT.test(html)) throw new Error('Expected office.js script tag in badge.html');
  return html.replace(OFFICE_SCRIPT, '');
}

export function build(base, out = path.join(ROOT, 'dist')) {
  if (!/^https:\/\/[^\s"<>]+$/.test(base)) throw new Error('Give the HTTPS address the files will be hosted at, e.g. https://example.com/ergopets');
  base = base.replace(/\/+$/, '');
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'src'), out, { recursive: true });
  fs.writeFileSync(path.join(out, 'pane', 'sheets.html'), sheetsPaneHtml(fs.readFileSync(path.join(out, 'pane', 'taskpane.html'), 'utf8')));
  fs.writeFileSync(path.join(out, 'pane', 'badge-sheets.html'), sheetsBadgeHtml(fs.readFileSync(path.join(out, 'pane', 'badge.html'), 'utf8')));
  const xml = fs.readFileSync(path.join(ROOT, 'manifest.template.xml'), 'utf8').replaceAll('{{BASE}}', base);
  fs.writeFileSync(path.join(out, 'manifest.xml'), xml);
  return { out, base };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--manifest-only') {
    console.log(`Wrote ${writeManifest(process.argv[3] || 'https://localhost:3000')}`);
    process.exit(0);
  }
  const base = process.argv[2] || process.env.BASE_URL;
  if (!base) { console.error('Usage: node tools/build.mjs https://your-host.example/ergopets'); process.exit(1); }
  const r = build(base);
  console.log(`Built ${r.out} for ${r.base}`);
}
