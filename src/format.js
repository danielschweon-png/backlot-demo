import { formatRange, formatDate, daysInclusive } from './engine/dates.js';
import { joinWords, mediaLabel, territoryLabel, categoryLabel } from './engine/labels.js';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
export const countWord = (n) => WORDS[n] ?? String(n);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const capital = (s) => s[0].toUpperCase() + s.slice(1);

/** Whole dollars when there are no cents, otherwise two places. */
export function money(cents) {
  const digits = cents % 100 ? 2 : 0;
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** An agreed change, without the "Ask them to" the request started with. */
export const changeText = (a) => capital(a.label.replace(/^Ask .+? to /, ''));

export const territories = (list) => joinWords(list.map(territoryLabel));

const seasonWords = (seasons) => (seasons === 'all' ? 'All seasons' : `Season${seasons.length > 1 ? 's' : ''} ${joinWords(seasons.map(String))}`);

export function describeScope(scope) {
  if (scope.kinds.length === 1) return scope.seasons === 'all' ? `All ${scope.kinds[0]}s` : `${capital(scope.kinds[0])}s of ${seasonWords(scope.seasons)}`;
  const kinds = scope.kinds.map((k) => (k === 'clip' && scope.minClipSeconds ? `clips of ${scope.minClipSeconds} seconds or longer` : `${k}s`));
  return `${seasonWords(scope.seasons)}, ${joinWords(kinds)}`;
}

/** "Season 3", from the seasons a deal licenses. */
export const seasonName = (deal) => seasonWords(deal.grants[0].scope.seasons);

/** True when a deliverable names a season that the deal no longer covers. */
export function lostSeason(obligation, coverage) {
  const season = Number(obligation.label.match(/Season (\d+)/)?.[1]);
  return Boolean(season) && coverage.length > 0 && !coverage.some((s) => s === 'all' || s.includes(season));
}

/** The terms of a deal, read from its current data so an agreed change always shows. */
export function dealTerms(deal) {
  const rows = [];
  for (const g of deal.grants) {
    rows.push({ label: 'Content', value: describeScope(g.scope), clauseId: g.clauseId });
    rows.push({ label: 'Media', value: capital(joinWords(g.media.map(mediaLabel))), clauseId: g.clauseId });
    rows.push({ label: 'Territory', value: territories(g.territories), clauseId: g.clauseId });
    rows.push({ label: 'Term', value: formatRange(g), clauseId: g.clauseId });
    if (g.exclusivity) {
      const ex = g.exclusivity;
      const against = ex.against === 'ALL' ? 'against every medium' : `against ${joinWords(ex.against.map(mediaLabel))}`;
      rows.push({ label: 'Exclusivity', value: `${daysInclusive(ex.start, ex.end)} days, ${formatRange(ex)}, ${against}`, clauseId: ex.clauseId });
    }
  }
  for (const s of deal.sponsorRights) {
    rows.push({
      label: s.type === 'prohibited' ? 'Barred sponsors' : 'Sponsorship',
      value: `${capital(categoryLabel(s.category))}s, ${formatRange(s)}`,
      clauseId: s.clauseId,
    });
  }
  for (const o of deal.obligations) rows.push({ label: 'Delivery', value: `${o.label} by ${formatDate(o.due)}`, clauseId: o.clauseId });
  for (const p of deal.payments) rows.push({ label: 'Payment', value: `${money(p.amountCents)} due ${formatDate(p.due)}`, clauseId: p.clauseId });
  return rows;
}
