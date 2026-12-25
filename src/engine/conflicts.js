import { overlapOf, formatRange, addDays, formatDate } from './dates.js';
import { resolveScope, sharedIds, sharedTerritories, covers } from './scope.js';
import { describeAssets, inTerritories, joinWords, mediaLabel, categoryLabel } from './labels.js';

const side = (deal, source, clauseId, role, range) => ({
  dealId: deal.id, sourceId: source.id, clauseId, role, start: range.start, end: range.end,
});

function build({ rule, holder, other, assetIds, overlap, territories, explanation }, dealId) {
  const parties = [holder, other];
  return {
    rule,
    severity: 'high', // Both rules mean that signing puts the studio in breach of a contract.
    dealId,
    otherDealId: parties.find((p) => p.dealId !== dealId).dealId,
    assetIds,
    overlap,
    territories,
    clauses: parties.map(({ dealId: d, clauseId }) => ({ dealId: d, clauseId })),
    parties,
    explanation,
  };
}

/** One deal's exclusivity window against another deal's grants. */
function exclusivityOverlaps(owner, other, assets) {
  const found = [];
  for (const g of owner.grants.filter((x) => x.exclusivity)) {
    for (const h of other.grants) {
      const ex = g.exclusivity;
      const assetIds = sharedIds(resolveScope(g.scope, assets), resolveScope(h.scope, assets));
      const territories = sharedTerritories(g.territories, h.territories);
      const overlap = overlapOf(ex, h);
      if (!assetIds.length || !territories.length || !overlap || !covers(ex, h.media)) continue;
      found.push({
        rule: 'EXCLUSIVITY_OVERLAP',
        holder: side(owner, g, ex.clauseId, 'exclusivity', ex),
        other: side(other, h, h.clauseId, 'grant', h),
        assetIds, overlap, territories,
        explanation: `${owner.counterparty} would be the only one allowed to show ${describeAssets(assetIds, assets)} from ${formatRange(overlap)}. ${other.counterparty} has the right to show the same content on ${joinWords(h.media.map(mediaLabel))} ${inTerritories(territories)} on those dates.`,
      });
    }
  }
  return found;
}

/** One deal bars a sponsor category that another deal grants. */
function categoryClashes(barring, granting, assets) {
  const found = [];
  for (const bar of barring.sponsorRights.filter((x) => x.type === 'prohibited')) {
    for (const grant of granting.sponsorRights.filter((x) => x.type === 'granted' && x.category === bar.category)) {
      const assetIds = sharedIds(resolveScope(bar.scope, assets), resolveScope(grant.scope, assets));
      const territories = sharedTerritories(bar.territories ?? ['WW'], grant.territories ?? ['WW']);
      const overlap = overlapOf(bar, grant);
      if (!assetIds.length || !territories.length || !overlap) continue;
      found.push({
        rule: 'CATEGORY_CLASH',
        holder: side(barring, bar, bar.clauseId, 'bar', bar),
        other: side(granting, grant, grant.clauseId, 'sponsor', grant),
        assetIds, overlap, territories,
        explanation: `${granting.counterparty} was promised ${categoryLabel(grant.category)} sponsorship of ${describeAssets(assetIds, assets)}. ${barring.counterparty} allows no ${categoryLabel(bar.category)} sponsor on the same content from ${formatRange(overlap)}.`,
      });
    }
  }
  return found;
}

/** Every conflict between a deal and a list of others. Works from either side. */
export function findConflicts(deal, otherDeals, assets) {
  return otherDeals.filter((o) => o.id !== deal.id).flatMap((o) => [
    ...exclusivityOverlaps(deal, o, assets),
    ...exclusivityOverlaps(o, deal, assets),
    ...categoryClashes(deal, o, assets),
    ...categoryClashes(o, deal, assets),
  ].map((c) => build(c, deal.id)));
}

/**
 * Checks one planned post. A deal never blocks a post that relies on that deal's own rights,
 * except for a sponsor it bars. Each reason has clearFrom, the first day that reason stops
 * applying, or null when waiting does not help.
 */
export function checkPublication(item, deals, assets) {
  const reasons = [];
  const onDay = (r) => r.start <= item.date && item.date <= r.end;
  const has = (scope) => resolveScope(scope, assets).includes(item.assetId);

  for (const d of deals) {
    if (d.id !== item.usesRightsFrom) {
      for (const g of d.grants.filter((x) => x.exclusivity)) {
        const ex = g.exclusivity;
        if (!onDay(ex) || !has(g.scope) || !covers(ex, [item.media])) continue;
        if (!sharedTerritories(g.territories, item.territories).length) continue;
        reasons.push({
          rule: 'EXCLUSIVITY_OVERLAP', dealId: d.id, clauseId: ex.clauseId, clearFrom: addDays(ex.end, 1),
          explanation: `${d.counterparty} is the only one allowed to show this from ${formatRange(ex)}.`,
        });
      }
    }
    for (const bar of d.sponsorRights) {
      if (bar.type !== 'prohibited' || bar.category !== item.sponsorCategory || !onDay(bar) || !has(bar.scope)) continue;
      reasons.push({
        rule: 'CATEGORY_CLASH', dealId: d.id, clauseId: bar.clauseId, clearFrom: addDays(bar.end, 1),
        explanation: `${d.counterparty} allows no ${categoryLabel(bar.category)} sponsor on this from ${formatRange(bar)}.`,
      });
    }
  }

  const source = deals.find((d) => d.id === item.usesRightsFrom);
  if (source) {
    const usable = source.grants.filter((g) => has(g.scope) && g.media.includes(item.media)
      && sharedTerritories(g.territories, item.territories).length);
    if (!usable.some(onDay)) {
      const next = usable.map((g) => g.start).filter((s) => s > item.date).sort()[0] ?? null;
      const last = usable.map((g) => g.end).filter((e) => e < item.date).sort().at(-1);
      reasons.push({
        rule: 'USAGE_RIGHTS_EXPIRED', dealId: source.id, clauseId: usable[0]?.clauseId ?? null, clearFrom: next, lastClear: last ?? null,
        explanation: last
          ? `The rights from the ${source.counterparty} deal ended on ${formatDate(last)}.`
          : `The ${source.counterparty} deal does not cover this use on ${formatDate(item.date)}.`,
      });
    }
  }
  return { status: reasons.length ? 'blocked' : 'clear', reasons };
}

/** Whether content can be licensed for a medium, a territory and a range of dates. */
export function getAvails({ assetId, media, territory, start, end }, deals, assets) {
  const exclusive = [];
  const licensed = [];
  for (const d of deals) {
    for (const g of d.grants) {
      if (!resolveScope(g.scope, assets).includes(assetId)) continue;
      if (!sharedTerritories(g.territories, [territory]).length) continue;
      const entry = (range, clauseId, exclusivity) => ({ dealId: d.id, clauseId, exclusive: exclusivity, start: range.start, end: range.end });
      if (g.exclusivity && covers(g.exclusivity, [media]) && overlapOf(g.exclusivity, { start, end })) {
        exclusive.push(entry(g.exclusivity, g.exclusivity.clauseId, true));
      } else if (g.media.includes(media) && overlapOf(g, { start, end })) {
        licensed.push(entry(g, g.clauseId, false));
      }
    }
  }
  if (exclusive.length) return { status: 'blocked', blockers: exclusive };
  if (licensed.length) return { status: 'licensed_non_exclusive', blockers: licensed };
  return { status: 'available', blockers: [] };
}
