// Everything the visitor changes. Memory only, so a reload starts the demo over. No page access.
import { findConflicts, applyAmendment, resolveScope } from './engine/index.js';
import { overlapOf } from './engine/dates.js';
import { sharedIds } from './engine/scope.js';
import { changeText } from './format.js';
import { DRAFT_ID } from './config.js';

export function createStore(seed) {
  const { assets, amendments, meta } = seed;
  const listeners = new Set();
  let state;

  const fresh = () => ({ deals: structuredClone(seed.deals), requests: {}, readings: {}, log: [] });
  const deal = (id) => state.deals.find((d) => d.id === id);
  const check = (deals) => findConflicts(deals.find((d) => d.id === DRAFT_ID), deals.filter((d) => d.id !== DRAFT_ID), assets);
  const same = (a, b) => a.rule === b.rule && a.otherDealId === b.otherDealId;
  const amend = (deals, a) => deals.map((d) => (d.id === a.dealId ? applyAmendment(d, a.patch) : d));
  const amendment = (id) => amendments.find((a) => a.id === id);
  const commit = (action, text) => {
    state.log.push({ n: state.log.length + 1, date: meta.today, action, text });
    listeners.forEach((fn) => fn(state.log.at(-1)));
  };

  /** Where each side of a conflict stands now, after any agreed change. */
  function sides(conflict) {
    const lanes = conflict.parties.map((p) => {
      const d = deal(p.dealId);
      const source = [...d.grants, ...d.sponsorRights].find((x) => x.id === p.sourceId);
      const range = p.role === 'exclusivity' ? source.exclusivity : source;
      return {
        ...p, start: range.start, end: range.end, was: { start: p.start, end: p.end },
        covers: sharedIds(resolveScope(source.scope, assets), conflict.assetIds).length > 0,
      };
    });
    return { lanes, shared: lanes.every((l) => l.covers) ? overlapOf(...lanes) : null };
  }

  /** What the engine finds if this fix alone is applied to the deals as they stand. */
  function preview(a) {
    const before = check(state.deals);
    const after = check(amend(state.deals, a));
    return {
      clears: before.filter((c) => !after.some((x) => same(c, x))).length,
      adds: after.filter((c) => !before.some((x) => same(c, x))).length,
    };
  }

  const cases = () => {
    const now = check(state.deals);
    return check(seed.deals).map((conflict) => {
      const options = amendments.filter((a) => a.resolves === conflict.rule && [conflict.dealId, conflict.otherDealId].includes(a.dealId));
      const chosen = options.find((a) => state.requests[a.id]) ?? null;
      const cleared = !now.some((c) => same(c, conflict));
      return {
        id: conflict.rule.toLowerCase().replaceAll('_', '-'),
        conflict, options, chosen, ...sides(conflict),
        status: cleared ? 'agreed' : chosen ? 'requested' : 'open',
      };
    });
  };

  const api = {
    seed, deal, cases, preview,
    get deals() { return state.deals; },
    get log() { return state.log; },
    open: () => check(state.deals),
    canSign: () => deal(DRAFT_ID).status === 'draft' && check(state.deals).length === 0,

    request(id) {
      const a = amendment(id);
      const c = cases().find((x) => x.options.includes(a));
      if (!c || c.status !== 'open') return;
      state.requests[id] = 'requested';
      commit('Requested', `Asked ${a.needsConsentFrom} to agree to this change. ${changeText(a)}.`);
    },
    withdraw(id) {
      if (state.requests[id] !== 'requested') return;
      delete state.requests[id];
      commit('Withdrew', `Took back the request to ${amendment(id).needsConsentFrom}.`);
    },
    agree(id) {
      if (state.requests[id] !== 'requested') return;
      const a = amendment(id);
      state.requests[id] = 'agreed';
      state.deals = amend(state.deals, a);
      const left = check(state.deals).length;
      commit('Agreed', `${a.needsConsentFrom} agreed. ${changeText(a)}. The check ran again and ${left === 0 ? 'no conflicts are left' : left === 1 ? 'one conflict is left' : `${left} conflicts are left`}.`);
    },
    /** The fields read from a contract, with what the visitor has confirmed so far. */
    reading(dealId) {
      const r = state.readings[dealId] ?? { fields: {}, saved: false };
      const { extraction } = seed.deals.find((d) => d.id === dealId);
      return {
        saved: r.saved,
        fields: extraction.map((f, i) => ({ ...f, value: r.fields[i] ?? f.value, confirmed: i in r.fields, edited: i in r.fields && r.fields[i] !== f.value })),
      };
    },
    /** Confirms fields by position. Pass a value to confirm one field with an edit. */
    confirmFields(dealId, indexes, value) {
      const r = (state.readings[dealId] ??= { fields: {}, saved: false });
      const { fields } = api.reading(dealId);
      if (r.saved || !indexes.length) return;
      for (const i of indexes) r.fields[i] = value ?? fields[i].value;
      const who = `the ${deal(dealId).counterparty} contract`;
      const one = fields[indexes[0]];
      if (indexes.length > 1) commit('Confirmed', `${indexes.length} fields in ${who}. ${indexes.map((i) => fields[i].label).join(', ')}.`);
      else if (value !== undefined && value !== one.value) commit('Edited', `${one.label} in ${who}. It now reads "${value}".`);
      else commit('Confirmed', `${one.label} in ${who}. ${one.value}.`);
    },
    saveReading(dealId) {
      const r = api.reading(dealId);
      if (r.saved || r.fields.some((f) => !f.confirmed)) return;
      state.readings[dealId].saved = true;
      commit('Saved', `The reading of the ${deal(dealId).counterparty} contract, with all ${r.fields.length} fields confirmed.`);
    },
    sign() {
      if (!api.canSign()) return;
      state.deals = state.deals.map((d) => (d.id !== DRAFT_ID ? d : {
        ...d, status: 'signed', signedOn: meta.today,
        payments: d.payments.map((p) => (p.status === 'not_signed' ? { ...p, status: 'scheduled' } : p)),
      }));
      commit('Signed', `Signed the ${deal(DRAFT_ID).name} with ${deal(DRAFT_ID).counterparty}.`);
    },
    reset() { state = fresh(); listeners.forEach((fn) => fn(null)); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  state = fresh();
  return api;
}
