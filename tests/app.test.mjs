// Tests for the story the interface tells. The rules themselves are covered in engine.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/state.js';
import { TRIGGERS } from '../src/clauses.js';
import { dealRoom, dealMemo } from '../src/views/deal-room.js';
import { overview } from '../src/views/overview.js';
import { intake } from '../src/views/intake.js';
import { rights, answer } from '../src/views/rights.js';
import { precedents } from '../src/views/precedents.js';
import { partnerships, finance, production, activity, firstClear } from '../src/views/after.js';
import { about } from '../src/views/about.js';
import { STEPS } from '../src/tour.js';
import { createUi } from '../src/ui.js';
import { html } from '../src/html.js';

const seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
const byStatus = (s) => s.cases().map((c) => c.status);

test('a fix goes from open, to requested, to agreed, and only then changes the deal', () => {
  const s = createStore(seed);
  assert.deepEqual(byStatus(s), ['open', 'open']);
  s.request('amend-porchlight');
  assert.deepEqual(byStatus(s), ['requested', 'open']);
  assert.equal(s.open().length, 2);
  s.agree('amend-porchlight');
  assert.deepEqual(byStatus(s), ['agreed', 'open']);
  assert.equal(s.cases()[0].shared, null);
});

test('either Voltade fix leads to a signature, and signing waits for both', () => {
  for (const fix of ['amend-voltade', 'amend-vireo-carveout']) {
    const s = createStore(seed);
    s.sign();
    assert.equal(s.deal('vireo-s3').status, 'draft');
    for (const id of ['amend-porchlight', fix]) { s.request(id); s.agree(id); }
    assert.ok(s.canSign());
    s.sign();
    assert.equal(s.deal('vireo-s3').status, 'signed');
    assert.equal(s.deal('vireo-s3').payments[0].status, 'scheduled');
    s.reset();
    assert.deepEqual(byStatus(s), ['open', 'open']);
  }
});

test('only one fix per conflict can be in play, and a request can be taken back', () => {
  const s = createStore(seed);
  s.agree('amend-voltade');
  s.request('amend-voltade');
  s.request('amend-vireo-carveout');
  assert.equal(s.cases()[1].chosen.id, 'amend-voltade');
  s.withdraw('amend-voltade');
  s.request('amend-vireo-carveout');
  assert.equal(s.cases()[1].chosen.id, 'amend-vireo-carveout');
});

test('every marked phrase is really in its clause', () => {
  for (const [key, phrases] of Object.entries(TRIGGERS)) {
    const [dealId, clauseId] = key.split(':');
    const { text } = seed.deals.find((d) => d.id === dealId).contract.find((c) => c.id === clauseId);
    for (const p of phrases) assert.match(text, p);
  }
});

test('the screens render in every state without holes', () => {
  const s = createStore(seed);
  const screens = [overview, intake, dealRoom, dealMemo, rights, precedents, partnerships, finance, production, activity, about];
  const look = () => screens.map((view) => view(s, createUi(seed))).forEach((v) => assert.doesNotMatch(String(v), /undefined|NaN|\[object|null/));
  look();
  for (const id of ['amend-porchlight', 'amend-vireo-carveout']) { s.request(id); look(); s.agree(id); look(); }
  s.sign(); look();
});

test('a reading saves only when every field is confirmed, and edits are logged', () => {
  const s = createStore(seed);
  const { fields } = s.reading('vireo-s3');
  s.confirmFields('vireo-s3', fields.map((_, i) => i).slice(1));
  s.saveReading('vireo-s3');
  assert.equal(s.reading('vireo-s3').saved, false);
  s.confirmFields('vireo-s3', [0], 'Season 3 only');
  s.saveReading('vireo-s3');
  assert.equal(s.reading('vireo-s3').saved, true);
  assert.equal(s.reading('vireo-s3').fields[0].edited, true);
  assert.deepEqual(s.log.map((e) => e.action), ['Confirmed', 'Edited', 'Saved']);
});

test('avails answers name the deal, the clause and the day it opens up', () => {
  const s = createStore(seed);
  const q = { assetId: 's3e01', media: 'AVOD', territory: 'US', start: '2026-08-01', end: '2026-08-31' };
  assert.match(answer(q, s).text, /^No, not if the Vireo deal is signed.*V3.*October 13, 2026/);
  assert.match(answer({ ...q, start: '2026-06-20', end: '2026-07-20' }, s).text, /opens up on October 13, 2026/);
  assert.match(answer({ ...q, start: '2026-11-01', end: '2026-11-30' }, s).text, /^Yes\. /);
  assert.match(answer({ ...q, assetId: 's1e01', media: 'FAST' }, s).text, /not exclusively.*Porchlight TV/);
  assert.equal(answer({ ...q, end: '2026-07-01' }, s).status, 'error');
});

test('planned posts give a first clear date, or say that waiting does not help', () => {
  const s = createStore(seed);
  const pub = (id) => seed.publications.find((p) => p.id === id);
  assert.equal(firstClear(pub('pub-1'), s), '2026-10-13');
  assert.equal(firstClear(pub('pub-3'), s), null);
  s.request('amend-vireo-carveout'); s.agree('amend-vireo-carveout');
  assert.equal(firstClear(pub('pub-4'), s), '2026-07-15');
});

test('the rights grid drops the conflict once the fix is agreed', () => {
  const s = createStore(seed);
  assert.match(String(rights(s, createUi(seed))), /g-hatch/);
  s.request('amend-porchlight'); s.agree('amend-porchlight');
  assert.doesNotMatch(String(rights(s, createUi(seed))), /g-hatch/);
});

test('every tour step has words in every state', () => {
  const s = createStore(seed);
  const read = () => STEPS.forEach((x) => { const t = x.text(s); assert.ok(t.length > 20); assert.doesNotMatch(t, /undefined|NaN/); });
  read();
  for (const id of ['amend-porchlight', 'amend-voltade']) { s.request(id); read(); s.agree(id); read(); }
  s.sign(); read();
});

test('small groups show no benchmark', () => {
  const ui = createUi(seed);
  ui.precedents.format = 'shortform';
  const out = String(precedents(createStore(seed), ui));
  assert.match(out, /No benchmark/);
  assert.doesNotMatch(out, /strip-plot/);
});

test('values from the data are escaped', () => {
  assert.equal(String(html`<p>${'<b>"x"'}</p>`), '<p>&lt;b&gt;&quot;x&quot;</p>');
});
