// Which words in each clause set off a rule. The wording itself always comes from the seed file.
import { html } from './html.js';

export const TRIGGERS = {
  'vireo-s3:V3': [/\d+ days/, /any other party/, /in any media/],
  'porchlight-fast:P2': [/all episodes/],
  'vireo-s3:V4': [/may not carry sponsorship from the energy drink category/],
  'voltade-brand:T2': [/exclusive energy drink sponsor/, /all episodes/],
};

export function markClause(dealId, clause) {
  const hits = (TRIGGERS[`${dealId}:${clause.id}`] ?? [])
    .map((re) => clause.text.match(re)).filter(Boolean)
    .map((m) => [m.index, m.index + m[0].length]).sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [from, to] of hits) {
    out.push(clause.text.slice(at, from), html`<mark>${clause.text.slice(from, to)}</mark>`);
    at = to;
  }
  return [...out, clause.text.slice(at)];
}
