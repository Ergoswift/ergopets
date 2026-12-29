import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, findPlaces } from '../../src/pane/places.js';
import { load, save, reset, loadPlace, savePlace } from '../../src/pane/storage.js';
import { getWeather, useFahrenheit } from '../../src/pane/weather.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('city list is well formed, and search is forgiving', () => {
  assert.ok(CITIES.length > 400);
  for (const c of CITIES) assert.ok(c.name && c.region && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180, JSON.stringify(c));
  assert.equal(findPlaces('newc')[0].region, 'NSW, Australia');
  assert.equal(findPlaces('MALMO')[0].name, 'Malmö');
  assert.deepEqual(findPlaces('Yass -34.84, 148.91'), [{ name: 'Yass', region: '-34.84, 148.91', lat: -34.8, lon: 148.9 }]);
  assert.deepEqual(findPlaces('99, 200'), []);
  assert.deepEqual(findPlaces('x'), []);
});

test('the chosen city survives a reset, a damaged save and an upgrade', () => {
  const s = store(), hobart = findPlaces('hobart')[0];
  savePlace(hobart, s);
  reset(s);
  assert.deepEqual(loadPlace(s), hobart);
  s.setItem('ergopets.v1', '{broken');
  assert.ok(load(s).yard.length);
  assert.deepEqual(loadPlace(s), hobart);
  save({ version: 1, sound: { volume: 0.2, match: false, on: { lofi: 0.4 } } }, s);
  const up = load(s);
  assert.equal(up.version, 2);
  assert.deepEqual(up.sound, { volume: 0.2, match: false, on: { lofi: 0.4 } });
  assert.equal(up.settings.events, 1);
  assert.deepEqual(loadPlace(s), hobart);
});

test('the chosen city is what the weather service is asked about', async () => {
  const urls = [];
  const fetchFn = async (u) => { urls.push(u); return { ok: false }; };
  const tzPlaces = { [Intl.DateTimeFormat().resolvedOptions().timeZone]: [1, 2, 'Zone'] };
  await getWeather({ enabled: true, place: findPlaces('hobart')[0], tzPlaces, provider: 'met-relay', relayUrl: 'https://r', storage: store(), fetchFn });
  assert.deepEqual(urls, ['https://r/forecast?lat=-42.9&lon=147.3']);
});

test('Fahrenheit only for people who are actually somewhere that uses it', () => {
  assert.equal(useFahrenheit('en-US', 'Australia/Sydney'), false);
  assert.equal(useFahrenheit('en-US', 'America/Chicago'), true);
  assert.equal(useFahrenheit('en-AU', 'Australia/Sydney'), false);
});
