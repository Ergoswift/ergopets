// The Windows download: what's in it, and (on Windows) that it installs and removes cleanly.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildSite } from '../tools/build_site.mjs';

const ID = '3b012583-5c30-4670-9500-312f30e0e593';
const INSTALL = 'Install ErgoPets.cmd', UNINSTALL = 'Uninstall ErgoPets.cmd';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ergopets-win-'));
const site = buildSite(path.join(tmp, 'site'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Read a zip of stored files back through its central directory. */
function unzip(buf) {
  const files = {}, end = buf.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  let p = buf.readUInt32LE(end + 16);
  for (let i = buf.readUInt16LE(end + 10); i > 0; i--) {
    const size = buf.readUInt32LE(p + 24), len = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    files[buf.toString('latin1', p + 46, p + 46 + len)] = buf.toString('utf8', at + 30 + len, at + 30 + len + size);
    p += 46 + len;
  }
  return files;
}
const files = unzip(fs.readFileSync(path.join(site, 'ErgoPets-Windows.zip')));

test('the page leads with the download and offers PowerShell second', () => {
  const html = fs.readFileSync(path.join(site, 'testers.html'), 'utf8');
  const zipAt = html.indexOf('href="ErgoPets-Windows.zip"'), psAt = html.indexOf('irm https://ergopets.app/addin/install.ps1 | iex');
  assert.ok(zipAt > 0 && psAt > zipAt);
  assert.match(html, /irm https:\/\/ergopets\.app\/addin\/uninstall\.ps1 \| iex/);
  // Both ways of installing use the same add-in, folder and registry entry, so either can remove the other.
  const ps = ['install', 'uninstall'].map((f) => fs.readFileSync(path.join(site, 'addin', `${f}.ps1`), 'utf8'));
  for (const s of ps) assert.ok(s.includes(ID) && s.includes('Ergoswift\\ErgoPets') && s.includes('Office\\16.0\\WEF\\Developer'));
  assert.ok(ps[1].includes('CurrentVersion\\Uninstall\\ErgoPets'));
});

test('the zip holds the hosted manifest and two plain scripts', () => {
  assert.deepEqual(Object.keys(files), ['manifest.xml', INSTALL, UNINSTALL]);
  assert.equal(files['manifest.xml'], fs.readFileSync(path.join(site, 'addin', 'manifest.xml'), 'utf8'));
  for (const name of [INSTALL, UNINSTALL]) {
    assert.ok(files[name].includes(ID));
    assert.doesNotMatch(files[name], /[^\r]\n/, 'Windows line endings');
    assert.doesNotMatch(files[name], /[^\x00-\x7f]/, 'ASCII only');
    assert.doesNotMatch(files[name], /powershell|curl|bitsadmin|certutil|https?:|MpPreference|Zone\.Identifier/i);
  }
});

test('install, then uninstall, leaves nothing behind', { skip: process.platform !== 'win32' && 'needs Windows' }, () => {
  // Runs copies pointed at a throwaway registry key and folder, so a real ErgoPets or an open Excel is untouched.
  const key = `HKCU\\Software\\ErgoPetsTest-${process.pid}`;
  const from = path.join(tmp, 'My downloads & (stuff)!'), local = path.join(tmp, "Local & (Tom's)!");
  const dir = path.join(local, 'Ergoswift', 'ErgoPets');
  fs.mkdirSync(from); fs.mkdirSync(local);
  const write = (name, excel = 'NOT-RUNNING.EXE') => {
    const text = files[name].replaceAll('HKCU\\Software', `${key}\\Software`).replaceAll('EXCEL.EXE', excel);
    assert.ok(!/HKCU\\Software\\Microsoft/.test(text));
    fs.writeFileSync(path.join(from, name), text);
  };
  const reg = (...args) => spawnSync('reg.exe', args, { encoding: 'utf8' });
  const run = (folder, name) => {
    const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${path.join(folder, name)}""`],
      { cwd: tmp, env: { ...process.env, LOCALAPPDATA: local }, input: '\r\n', encoding: 'utf8', windowsVerbatimArguments: true });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const office = `${key}\\Software\\Microsoft\\Office\\16.0\\WEF\\Developer`;
  const apps = `${key}\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ErgoPets`;
  try {
    write(INSTALL); write(UNINSTALL);
    let r = run(from, INSTALL);
    assert.equal(r.code, 1); assert.match(r.out, /Extract All/); // opened from inside the zip

    fs.writeFileSync(path.join(from, 'manifest.xml'), files['manifest.xml']);
    write(INSTALL, 'node.exe');
    r = run(from, INSTALL);
    assert.equal(r.code, 1); assert.match(r.out, /close Excel/);
    assert.ok(!fs.existsSync(dir));

    write(INSTALL);
    reg('add', office, '/v', 'someone-else', '/d', 'keep me', '/f');
    r = run(from, INSTALL);
    assert.equal(r.code, 0, r.out); assert.match(r.out, /is installed/);
    assert.ok(reg('query', office, '/v', ID).stdout.includes(path.join(dir, 'manifest.xml')));
    assert.ok(reg('query', apps, '/v', 'UninstallString').stdout.includes(`"${path.join(dir, UNINSTALL)}"`));

    r = run(dir, UNINSTALL); // the installed copy, as Windows Settings runs it
    assert.equal(r.code, 0, r.out); assert.match(r.out, /is removed/);
    assert.doesNotMatch(r.out, /cannot|error/i);
    assert.ok(!fs.existsSync(dir));
    assert.notEqual(reg('query', office, '/v', ID).status, 0);
    assert.notEqual(reg('query', apps).status, 0);
    assert.match(reg('query', office, '/v', 'someone-else').stdout, /keep me/);
    assert.equal(run(from, UNINSTALL).code, 0, 'the extracted copy works too, even if already removed');
  } finally {
    reg('delete', key, '/f');
  }
});
