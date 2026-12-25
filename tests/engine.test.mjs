// Acceptance tests for the rules engine. Written before the app.
// Do not edit, skip or weaken these to make a build pass. Add your own tests in other files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  resolveScope, findConflicts, checkPublication, getAvails,
  applyAmendment, buildStatement, benchmarkTerm, getDeadlines,
} from '../src/engine/index.js';

const load = () => JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));
const seed = load();
const { assets, deals, publications, amendments, comparables, statement, meta } = seed;
const deal = (id) => deals.find((d) => d.id === id);
const others = (id, list = deals) => list.filter((d) => d.id !== id);
const pub = (id) => publications.find((p) => p.id === id);
const amended = (...ids) => ids.reduce((list, id) => {
  const a = amendments.find((x) => x.id === id);
  return list.map((d) => (d.id === a.dealId ? applyAmendment(d, a.patch) : d));
}, deals);
const check = (list, id = 'vireo-s3') => findConflicts(list.find((d) => d.id === id), others(id, list), assets);
const S3 = ['s3e01', 's3e02', 's3e03', 's3e04', 's3e05', 's3e06'];
const sorted = (x) => [...x].sort();

test('"all episodes" covers every season, but not trailers, clips or shorts', () => {
  const ids = resolveScope(deal('porchlight-fast').grants[0].scope, assets);
  assert.equal(ids.length, 18);
  for (const id of S3) assert.ok(ids.includes(id));
  assert.ok(!ids.includes('s3-trailer'));
});

test('a clip is covered only when it meets the minimum length', () => {
  const ids = resolveScope(deal('vireo-s3').grants[0].scope, assets);
  assert.ok(ids.includes('s3-clip-long'));
  assert.ok(!ids.includes('s3-clip-short'));
});

test('the Vireo draft has exactly the two conflicts from the pitch', () => {
  assert.deepEqual(sorted(check(deals).map((c) => c.rule)), ['CATEGORY_CLASH', 'EXCLUSIVITY_OVERLAP']);
});

test('the FAST overlap names the episodes, dates, territories and clauses', () => {
  const c = check(deals).find((x) => x.rule === 'EXCLUSIVITY_OVERLAP');
  assert.equal(c.otherDealId, 'porchlight-fast');
  assert.deepEqual(sorted(c.assetIds), S3);
  assert.deepEqual(c.overlap, { start: '2026-07-15', end: '2026-10-12' });
  assert.deepEqual(sorted(c.territories), ['CA', 'US']);
  assert.equal(c.severity, 'high');
  assert.deepEqual(
    sorted(c.clauses.map((x) => `${x.dealId}:${x.clauseId}`)),
    ['porchlight-fast:P2', 'vireo-s3:V3'],
  );
  assert.ok(c.explanation.length > 40);
});

test('the energy drink clash runs through September', () => {
  const c = check(deals).find((x) => x.rule === 'CATEGORY_CLASH');
  assert.equal(c.otherDealId, 'voltade-brand');
  assert.deepEqual(sorted(c.assetIds), S3);
  assert.deepEqual(c.overlap, { start: '2026-07-15', end: '2026-09-30' });
});

test('conflicts are the same from either side of the deal', () => {
  const c = findConflicts(deal('porchlight-fast'), [deal('vireo-s3')], assets);
  assert.equal(c.length, 1);
  assert.equal(c[0].rule, 'EXCLUSIVITY_OVERLAP');
});

test('back-to-back windows do not conflict, and a one-day overlap does', () => {
  const window = (start, end) => ({
    ...deal('openview-window'),
    grants: [{ ...deal('openview-window').grants[0], scope: deal('vireo-s3').grants[0].scope, start, end, exclusivity: null }],
  });
  assert.equal(findConflicts(deal('vireo-s3'), [window('2026-07-01', '2026-07-14')], assets).length, 0);
  assert.equal(findConflicts(deal('vireo-s3'), [window('2026-07-01', '2026-07-15')], assets).length, 1);
  assert.equal(findConflicts(deal('vireo-s3'), [window('2026-10-13', '2026-12-31')], assets).length, 0);
});

test('different territories do not conflict', () => {
  const uk = applyAmendment(deal('vireo-s3'), { 'grants.0.territories': ['GB'] });
  assert.ok(!findConflicts(uk, [deal('porchlight-fast')], assets).length);
});

test('exclusivity against one medium ignores the others', () => {
  const svodOnly = applyAmendment(deal('vireo-s3'), { 'grants.0.exclusivity.against': ['SVOD'] });
  assert.ok(!findConflicts(svodOnly, [deal('porchlight-fast')], assets).length);
});

test('signed deals other than the draft have no conflicts between them', () => {
  const signed = deals.filter((d) => d.status === 'signed');
  for (const d of signed) assert.deepEqual(findConflicts(d, others(d.id, signed), assets), [], d.id);
});

test('each amendment clears only the conflict it targets', () => {
  assert.deepEqual(check(amended('amend-porchlight')).map((c) => c.rule), ['CATEGORY_CLASH']);
  assert.deepEqual(check(amended('amend-voltade')).map((c) => c.rule), ['EXCLUSIVITY_OVERLAP']);
  assert.deepEqual(check(amended('amend-vireo-carveout')).map((c) => c.rule), ['EXCLUSIVITY_OVERLAP']);
  assert.deepEqual(check(amended('amend-porchlight', 'amend-voltade')), []);
  assert.deepEqual(check(amended('amend-porchlight', 'amend-vireo-carveout')), []);
});

test('the engine never changes its inputs', () => {
  amended('amend-porchlight', 'amend-voltade');
  check(deals);
  assert.deepEqual(seed, load());
});

test('the pre-publish check blocks a long clip and allows a short one', () => {
  const long = checkPublication(pub('pub-1'), deals, assets);
  assert.equal(long.status, 'blocked');
  assert.equal(long.reasons[0].dealId, 'vireo-s3');
  assert.equal(long.reasons[0].rule, 'EXCLUSIVITY_OVERLAP');
  assert.equal(checkPublication(pub('pub-2'), deals, assets).status, 'clear');
});

test('the pre-publish check catches expired brand usage rights', () => {
  const late = checkPublication(pub('pub-3'), deals, assets);
  assert.equal(late.status, 'blocked');
  assert.equal(late.reasons[0].rule, 'USAGE_RIGHTS_EXPIRED');
  assert.equal(checkPublication({ ...pub('pub-3'), date: '2027-03-31' }, deals, assets).status, 'clear');
});

test('the pre-publish check lets a licensee use its own exclusive window, but not a barred sponsor', () => {
  const r = checkPublication(pub('pub-4'), deals, assets);
  assert.deepEqual(r.reasons.map((x) => x.rule), ['CATEGORY_CLASH']);
  assert.equal(checkPublication({ ...pub('pub-4'), sponsorCategory: null }, deals, assets).status, 'clear');
});

test('avails say what is free, licensed or blocked', () => {
  const ask = (assetId, media, start, end, territory = 'US') =>
    getAvails({ assetId, media, territory, start, end }, deals, assets).status;
  assert.equal(ask('s3e01', 'AVOD', '2026-08-01', '2026-08-31'), 'blocked');
  assert.equal(ask('s3e01', 'AVOD', '2026-11-01', '2026-11-30'), 'available');
  assert.equal(ask('s1e01', 'FAST', '2026-08-01', '2026-08-31'), 'licensed_non_exclusive');
  assert.equal(ask('s1e01', 'FAST', '2026-08-01', '2026-08-31', 'GB'), 'available');
});

test('the collaborator statement recoups costs and reconciles to the cent', () => {
  const s = buildStatement(statement);
  assert.equal(s.grossCents, 15195387);
  assert.equal(s.feeCents, 1519539);
  assert.equal(s.recoupedCents, 2140000);
  assert.equal(s.netCents, 11535848);
  assert.equal(s.participants.length, 3);
  assert.equal(s.participants.reduce((t, p) => t + p.amountCents, 0) + s.studioCents, s.netCents);
  assert.equal(s.participants[0].amountCents, 1441981);
});

test('nobody is paid until costs are recouped', () => {
  const s = buildStatement({ ...statement, unrecoupedCostCents: 20000000 });
  assert.equal(s.netCents, 0);
  assert.ok(s.participants.every((p) => p.amountCents === 0));
  assert.equal(s.carriedForwardCents, 20000000 - (s.grossCents - s.feeCents));
});

test('a 90-day window is off-market against comparable deals', () => {
  const pool = comparables.filter((c) => c.format === 'longform' && c.audienceBand === meta.audienceBand);
  const b = benchmarkTerm(90, pool.map((c) => c.exclusivityDays));
  assert.deepEqual([b.n, b.median, b.p75, b.offMarket], [9, 45, 60, true]);
  assert.equal(benchmarkTerm(45, pool.map((c) => c.exclusivityDays)).offMarket, false);
});

test('too few comparables gives no benchmark', () => {
  const b = benchmarkTerm(10, [14, 7]);
  assert.equal(b.enough, false);
  assert.equal(b.median, null);
});

test('deadlines cover obligations, expiring rights and payments, soonest first', () => {
  const list = getDeadlines(deals, meta.today, 60);
  const ids = list.map((x) => x.sourceId);
  for (const id of ['porchlight-o1', 'openview-o1', 'brightkettle-o1', 'skylark-g1', 'voltade-p1', 'openview-p1']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('vireo-o1'), 'a draft creates no obligations');
  assert.ok(!ids.includes('porchlight-p1'), 'paid items are left out');
  assert.equal(list.find((x) => x.sourceId === 'voltade-p1').state, 'overdue');
  assert.deepEqual(list.map((x) => x.date), sorted(list.map((x) => x.date)));
});
