import { addDays } from './dates.js';

/** A changed copy of a deal. Patch keys are dotted paths, such as "grants.0.scope.seasons". */
export function applyAmendment(deal, patch) {
  const copy = structuredClone(deal);
  for (const [path, value] of Object.entries(patch)) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((node, k) => (node && Object.hasOwn(node, k) ? node[k] : undefined), copy);
    if (target === null || typeof target !== 'object' || !Object.hasOwn(target, last)) {
      throw new Error(`Amendment path not found in ${deal.id}, ${path}`);
    }
    target[last] = structuredClone(value);
  }
  return copy;
}

const bps = (cents, rate) => Math.round((cents * rate) / 10000);

/** Fee first, then costs, then shares. The studio keeps the rounding remainder. */
export function buildStatement({ revenue, distributionFeeBps, unrecoupedCostCents, participants }) {
  const grossCents = revenue.reduce((t, r) => t + r.amountCents, 0);
  const feeCents = bps(grossCents, distributionFeeBps);
  const recoupedCents = Math.min(unrecoupedCostCents, grossCents - feeCents);
  const netCents = grossCents - feeCents - recoupedCents;
  const paid = participants.map((p) => ({ ...p, amountCents: bps(netCents, p.shareBps) }));
  return {
    grossCents, feeCents, recoupedCents, netCents,
    carriedForwardCents: unrecoupedCostCents - recoupedCents,
    participants: paid,
    studioCents: netCents - paid.reduce((t, p) => t + p.amountCents, 0),
  };
}

export const MIN_COMPARABLES = 5;

/** Linear interpolation between the closest ranks. */
function percentile(sorted, p) {
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low);
}

/** Where a value falls against comparable deals. Fewer than five gives no benchmark. */
export function benchmarkTerm(value, values) {
  const n = values.length;
  if (n < MIN_COMPARABLES) return { n, enough: false, median: null, p75: null, offMarket: null };
  const sorted = [...values].sort((a, b) => a - b);
  const p75 = percentile(sorted, 0.75);
  return { n, enough: true, median: percentile(sorted, 0.5), p75, offMarket: value > p75 };
}

/** What signed deals need in the coming days, plus anything already late. Soonest first. */
export function getDeadlines(deals, today, horizonDays) {
  const last = addDays(today, horizonDays);
  const items = deals.filter((d) => d.status === 'signed').flatMap((d) => [
    ...d.obligations.filter((o) => !o.done).map((o) => ({
      sourceId: o.id, kind: 'obligation', label: o.label, date: o.due, owner: o.owner, clauseId: o.clauseId, late: o.due < today,
    })),
    ...d.payments.filter((p) => p.status !== 'paid').map((p) => ({
      sourceId: p.id, kind: 'payment', label: p.label, date: p.due, amountCents: p.amountCents, clauseId: p.clauseId, late: p.status === 'overdue' || p.due < today,
    })),
    ...d.grants.filter((g) => g.end >= today).map((g) => ({
      sourceId: g.id, kind: 'expiry', label: `${d.name} ends`, date: g.end, clauseId: g.clauseId, late: false,
    })),
  ].map(({ late, ...x }) => ({ ...x, dealId: d.id, counterparty: d.counterparty, state: late ? 'overdue' : 'upcoming' })));
  return items.filter((x) => x.date <= last)
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));
}
