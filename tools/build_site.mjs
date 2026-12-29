// Build the ErgoPets website into dist-site/: the pages in site/ plus the
// add-in's own pet engine, sprite renderer and art under lib/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { zip } from './zip.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The Windows download: the hosted manifest plus the two scripts people double-click. */
export function windowsZip(manifest) {
  const script = (name) => [name, fs.readFileSync(path.join(ROOT, 'installer', 'windows', name), 'utf8').replace(/\r?\n/g, '\r\n')];
  return zip([['manifest.xml', manifest], script('Install ErgoPets.cmd'), script('Uninstall ErgoPets.cmd')]);
}

export function buildSite(out = path.join(ROOT, 'dist-site')) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'site'), out, { recursive: true });
  for (const f of ['engine/yard.js', 'engine/letter.js', 'render/sprites.js', 'render/postie.js', 'pane/copy.js', 'assets/pets.json', 'assets/scene-day.png', 'assets/scene-night.png']) {
    fs.cpSync(path.join(ROOT, 'src', f), path.join(out, 'lib', f));
  }
  // The hosted add-in that testers' Excel loads.
  build('https://ergopets.app/addin', path.join(out, 'addin'));
  fs.writeFileSync(path.join(out, 'ErgoPets-Windows.zip'), windowsZip(fs.readFileSync(path.join(out, 'addin', 'manifest.xml'), 'utf8')));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Built ${buildSite()}`);
