// The website build: everything the pages point at is there, and Cloudflare serves it as plain files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../tools/build_site.mjs';

const out = buildSite(fs.mkdtempSync(path.join(os.tmpdir(), 'ergopets-site-')));
const has = (f) => fs.existsSync(path.join(out, f));

test('every file the home page and its scripts use is in the build', () => {
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  for (const [, f] of html.matchAll(/(?:src|href|srcset)="(?!https?:|#)([^"]+)"/g)) assert.ok(has(f), f);
  const js = ['site.js', 'critters.js'].map((f) => fs.readFileSync(path.join(out, f), 'utf8')).join('\n');
  for (const [, f] of js.matchAll(/(?:from |fetch\()'(?:\.\/)?(lib\/[^']+)'/g)) assert.ok(has(f), f);
  const [, og] = html.match(/og:image" content="https:\/\/ergopets\.app\/([^"]+)"/);
  assert.ok(has(og), og);
});

test('the letter page has everything it uses, stays out of search, and may only talk to this site', () => {
  const html = fs.readFileSync(path.join(out, 'mail.html'), 'utf8');
  for (const [, f] of html.matchAll(/(?:src|href)="(?!https?:|#|\.\/")([^"]+)"/g)) assert.ok(has(f) || has(`${f}.html`), f);
  for (const [, f] of fs.readFileSync(path.join(out, 'mail.js'), 'utf8').matchAll(/(?:from |fetch\()'(?:\.\/)?(lib\/[^']+)'/g)) assert.ok(has(f), f);
  assert.ok(has(html.match(/og:image" content="https:\/\/ergopets\.app\/([^"]+)"/)[1]));
  assert.match(html, /noindex/);
  assert.match(fs.readFileSync(path.join(out, '_headers'), 'utf8'), /^\/mail\r?\n  Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self';/m);
});

test('the hosted add-in is included, and its scripts are served as text', () => {
  for (const f of ['addin/manifest.xml', 'addin/pane/taskpane.html', 'addin/install.ps1', 'addin/uninstall.ps1', '404.html', 'robots.txt']) assert.ok(has(f), f);
  const headers = fs.readFileSync(path.join(out, '_headers'), 'utf8');
  for (const f of ['install', 'uninstall']) assert.match(headers, new RegExp(`/addin/${f}\\.ps1\\r?\\n  Content-Type: text/plain`));
});

test('Cloudflare may not add its visitor counter to the add-in or to letters', () => {
  const headers = fs.readFileSync(path.join(out, '_headers'), 'utf8').replaceAll('\r\n', '\n');
  const pages = fs.readdirSync(path.join(out, 'addin'), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.html'));
  assert.ok(pages.includes('pane/taskpane.html'));
  for (const p of ['/mail', ...pages.map((f) => `/addin/${f.slice(0, -5)}`)]) {
    const rule = headers.split(/\n(?=\/)/).find((r) => r.startsWith(`${p}\n`));
    assert.match(rule ?? '', /\n  Cache-Control: public, .*no-transform/, p);
  }
});

test('the tester page stays out of search and nothing links to it', () => {
  assert.match(fs.readFileSync(path.join(out, 'testers.html'), 'utf8'), /noindex/);
  assert.doesNotMatch(fs.readFileSync(path.join(out, 'index.html'), 'utf8'), /testers/);
});

test('search engines get a sitemap of every public page, and each page names its own address', () => {
  const listed = [...fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/ergopets\.app\/([^<]*)<\/loc>/g)].map((m) => m[1]);
  const pages = fs.readdirSync(out).filter((f) => f.endsWith('.html') && !f.startsWith('google') && !/name="robots" content="noindex/.test(fs.readFileSync(path.join(out, f), 'utf8')));
  assert.deepEqual(listed.sort(), pages.map((f) => f.replace(/\.html$/, '').replace(/^index$/, '')).sort());
  for (const p of listed) assert.ok(fs.readFileSync(path.join(out, `${p || 'index'}.html`), 'utf8').includes(`rel="canonical" href="https://ergopets.app/${p}"`), p);
  assert.match(fs.readFileSync(path.join(out, 'robots.txt'), 'utf8'), /^Sitemap: https:\/\/ergopets\.app\/sitemap\.xml/m);
  const [, ld] = fs.readFileSync(path.join(out, 'index.html'), 'utf8').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.equal(JSON.parse(ld)['@graph'].length, 3);
});
