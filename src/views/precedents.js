import { html } from '../html.js';
import { DRAFT_ID } from '../config.js';
import { benchmarkTerm, resolveScope, MIN_COMPARABLES } from '../engine/index.js';
import { daysInclusive } from '../engine/dates.js';
import { money, plural, countWord } from '../format.js';

const FORMAT = { longform: 'Long form', shortform: 'Short form' };
const distinct = (list, key) => [...new Set(list.map((c) => c[key]))];

/** Every sample deal is one dot. Lines mark the median and the 75th percentile. */
function strip(pool, b, draftDays, name) {
  const max = Math.ceil((Math.max(draftDays, ...pool.map((c) => c.exclusivityDays)) + 10) / 30) * 30;
  const x = (d) => `left:${((d / max) * 100).toFixed(2)}%`;
  const seen = {};
  const ticks = Array.from({ length: max / 30 + 1 }, (_, i) => i * 30);
  return html`<figure class="strip">
    <figcaption>Days of exclusivity in ${plural(b.n, 'sample deal')}</figcaption>
    <div class="strip-plot" aria-hidden="true">
      <p class="strip-draft" style="${x(draftDays)}"><span>${name}, ${draftDays}</span></p>
      ${pool.map((c) => { const k = seen[c.exclusivityDays] = (seen[c.exclusivityDays] ?? 0) + 1; return html`<i class="dot" title="${plural(c.exclusivityDays, 'day')}" style="${x(c.exclusivityDays)};bottom:${(k - 1) * 18 + 6}px"></i>`; })}
      <div class="strip-axis">${ticks.map((t) => html`<span style="${x(t)}">${t}</span>`)}</div>
    </div>
    <div class="strip-marks" aria-hidden="true"><p style="${x(b.median)}">Median ${b.median}</p><p style="${x(b.p75)}">75th percentile ${b.p75}</p></div>
  </figure>`;
}

export function precedents(store, { precedents: ui }) {
  const { comparables, assets } = store.seed;
  const draft = store.deal(DRAFT_ID);
  const [g] = draft.grants;
  const who = `${draft.counterparty} ${draft.status === 'draft' ? 'draft' : 'deal'}`;
  const days = daysInclusive(g.exclusivity.start, g.exclusivity.end);
  const episodes = resolveScope(g.scope, assets).filter((id) => assets.find((a) => a.id === id).kind === 'episode').length;
  const fee = draft.payments.reduce((t, p) => t + p.amountCents, 0) / episodes;
  const pool = comparables.filter((c) => c.format === ui.format && c.audienceBand === ui.audience);
  const b = benchmarkTerm(days, pool.map((c) => c.exclusivityDays));
  const f = benchmarkTerm(fee, pool.map((c) => c.feePerEpisodeUsd * 100));
  const select = (id, label, key, values, name) => html`<div><label for="${id}">${label}</label><select id="${id}" name="${key}" data-change="precedents">${values.map((v) => html`<option value="${v}" ${v === ui[key] ? html`selected` : ''}>${name(v)}</option>`)}</select></div>`;
  const place = (r) => (r.offMarket ? 'above most comparable deals' : 'inside the usual range');
  return html`<article class="screen">
    <header class="screen-head"><h1 id="page-title" tabindex="-1">Is ${days} days of exclusivity normal?</h1>
      <p class="lede">${!b.enough ? `There are too few comparable deals here to say.` : `${b.offMarket ? 'No. It is longer than most.' : 'Yes. It is inside the usual range.'} The median is ${b.median} days across ${plural(b.n, 'comparable streamer deal')}.`}</p>
      <p class="plain-note"><strong>This is sample data.</strong> All ${comparables.length} deals behind this screen are invented. In real use, deals would be anonymized and studios would opt in.</p></header>
    <div class="form filters" role="group" aria-label="Choose comparable deals">
      ${select('p-format', 'Format', 'format', distinct(comparables, 'format'), (v) => FORMAT[v])}
      ${select('p-audience', 'Audience size', 'audience', distinct(comparables, 'audienceBand'), (v) => v)}
    </div>
    ${b.enough ? html`<section aria-label="Benchmark">
      ${strip(pool, b, days, who)}
      <table class="terms bench"><thead><tr><th scope="col">Term</th><th scope="col">${who}</th><th scope="col">Median</th><th scope="col">75th percentile</th><th scope="col">Where it falls</th></tr></thead><tbody>
        <tr><th scope="row">Exclusivity</th><td>${days} days</td><td>${b.median} days</td><td>${b.p75} days</td><td>${b.offMarket ? 'Above' : 'Inside'}</td></tr>
        <tr><th scope="row">Fee per episode</th><td>${money(fee)}</td><td>${money(f.median)}</td><td>${money(f.p75)}</td><td>${f.offMarket ? 'Above' : 'Inside'}</td></tr>
      </tbody></table>
      <p>The exclusivity is ${place(b)}${b.offMarket === f.offMarket ? ', and so is the fee' : `. The fee is ${place(f)}`}. Weigh the two together before you ask for a shorter window.</p>
      <details class="why" data-keep="sample"><summary>See the ${plural(b.n, 'sample deal')}</summary>
        <table class="terms bench"><thead><tr><th scope="col">Sample deal</th><th scope="col">Exclusivity</th><th scope="col">Fee per episode</th></tr></thead><tbody>${pool.map((c, i) => html`<tr><th scope="row">Deal ${i + 1}</th><td>${c.exclusivityDays} days</td><td>${money(c.feePerEpisodeUsd * 100)}</td></tr>`)}</tbody></table>
      </details>
    </section>` : html`<section class="too-few" aria-label="No benchmark"><h2>No benchmark for this group</h2>
      <p>Only ${plural(b.n, 'deal')} ${b.n === 1 ? 'matches' : 'match'}. ${countWord(MIN_COMPARABLES)} is the minimum, because a smaller group could reveal the terms of a single studio's deal.</p></section>`}
  </article>`;
}
