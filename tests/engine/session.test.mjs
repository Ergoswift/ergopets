import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionAt, pauseSession, resumeSession, restFor } from '../../src/engine/wellbeing.js';
import { clock } from '../../src/pane/badge.js';
import { upgrade } from '../../src/pane/storage.js';

const MIN = 60000;
const focus = (extra) => ({ id: 'focus', minutes: 25, since: 0, until: 25 * MIN, pausedAt: null, rest: null, ...extra });

test('a session counts down, and the time spent paused does not count', () => {
  const m = focus();
  assert.deepEqual(sessionAt(m, 7 * MIN), { phase: 'running', left: 18 * MIN });
  pauseSession(m, 7 * MIN);
  pauseSession(m, 9 * MIN); // a second press changes nothing
  assert.deepEqual(sessionAt(m, 60 * MIN), { phase: 'paused', left: 18 * MIN });
  resumeSession(m, 60 * MIN);
  assert.deepEqual(sessionAt(m, 60 * MIN), { phase: 'running', left: 18 * MIN });
  assert.equal(60 * MIN - m.since, 7 * MIN, 'the seedling carries on from where it was');
  resumeSession(m, 70 * MIN);
  assert.equal(sessionAt(m, 60 * MIN).left, 18 * MIN);
});

test('without a timer there is nothing to pause; the break ends in a quiet offer that slips away', () => {
  const m = focus({ until: null });
  pauseSession(m, MIN);
  assert.equal(m.pausedAt, null);
  assert.deepEqual(sessionAt(m, MIN), { phase: 'open' });
  const after = { id: 'free', rest: restFor(25) };
  assert.deepEqual(sessionAt(after, 0), { phase: 'rest', left: 5 * MIN });
  assert.deepEqual(sessionAt(after, 5 * MIN), { phase: 'ready' });
  assert.equal(sessionAt(after, 10 * MIN), null);
  assert.equal(restFor(50), 10 * MIN);
  assert.equal(sessionAt({ id: 'free' }, 0), null);
});

test('the clock rounds up, and older saves gain the new fields', () => {
  assert.deepEqual([18 * MIN, 61000, 1, 0, -5].map(clock), ['18:00', '1:01', '0:01', '0:00', '0:00']);
  const m = upgrade({ version: 2, mode: { id: 'focus', minutes: 25 } }).mode;
  assert.deepEqual([m.pausedAt, m.rest], [null, null]);
  assert.deepEqual(upgrade({ version: 1 }).sound, { volume: 0.5, match: true, on: { lofi: 0.5 } }, 'lofi is ready to go');
});

test('a save from Premium opens in the free version, and nothing in it is thrown away', () => {
  const breathing = { id: 'box', minutes: 3 };
  const s = upgrade({ version: 2, mode: { id: 'unwind', last: 'energise', minutes: 25, until: 99 }, sound: { volume: 0.2, match: false, on: { waves: 0.6, lofi: 0.4 } }, breathing, settings: { windDown: true } });
  assert.deepEqual([s.mode.id, s.mode.last, s.mode.until], ['free', undefined, null]);
  assert.deepEqual(s.sound, { volume: 0.2, match: false, on: { waves: 0.6, lofi: 0.4 } });
  assert.deepEqual(s.breathing, breathing);
  assert.equal(s.settings.windDown, true);
  for (const bad of [{ sound: 'x', mode: 7 }, { sound: { volume: 'loud', on: [1] }, mode: { id: 'constructor' } }, { sound: { on: null }, mode: null }]) {
    const t = upgrade(bad);
    assert.equal(t.sound.volume, 0.5);
    assert.ok(t.sound.on && !Array.isArray(t.sound.on));
    assert.equal(t.mode.id, 'free');
  }
});
