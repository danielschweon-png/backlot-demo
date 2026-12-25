// The screens that pick up what was signed. Partnerships, finance, production and activity.
import { html } from '../html.js';
import { DRAFT_ID } from '../config.js';
import { buildStatement, checkPublication, resolveScope } from '../engine/index.js';
import { formatDate, formatRange } from '../engine/dates.js';
import { categoryLabel, mediaLabel, inTerritories } from '../engine/labels.js';
import { money, plural, countWord, describeScope, capital, lostSeason } from '../format.js';
import { invoices, owed } from '../money.js';

const head = (title, lede) => html`<header class="screen-head"><h1 id="page-title" tabindex="-1">${title}</h1><p class="lede">${lede}</p></header>`;
const mark = (ok, word) => html`<strong class="${ok ? 'ok' : 'status-open'}"><span class="glyph" aria-hidden="true">${ok ? '✓' : '✕'}</span>${word}</strong>`;

export function partnerships(store) {
  const { today } = store.seed.meta;
  const brands = store.deals.filter((d) => d.counterpartyType === 'Brand' && d.status === 'signed');
  const items = brands.flatMap((d) => [
    ...d.obligations.filter((o) => !o.done).map((o) => ({ date: o.due, kind: 'Deliverable', title: o.label, note: lostSeason(o, d.sponsorRights.map((s) => s.scope.seasons)) ? 'The agreed change took this season out of the deal. Settle what replaces it' : `${o.owner} owns this`, clauseId: o.clauseId, d })),
    ...d.sponsorRights.map((s) => ({ date: s.end, kind: 'Renewal', title: `${capital(categoryLabel(s.category))} sponsorship ends`, note: `Covers ${describeScope(s.scope)[0].toLowerCase() + describeScope(s.scope).slice(1)} from ${formatDate(s.start)}`, clauseId: s.clauseId, d })),
    ...d.grants.map((g) => ({ date: g.end, kind: 'Usage rights', title: `Right to use ${countWord(resolveScope(g.scope, store.seed.assets).length).toLowerCase()} ${g.scope.kinds.join(' and ')}s ends`, note: `${capital(g.media.map(mediaLabel).join(', '))} ${inTerritories(g.territories)}. Renew to use them after this date`, clauseId: g.clauseId, d })),
  ]).filter((x) => x.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const limits = store.deals.flatMap((d) => d.sponsorRights.filter((s) => s.type === 'prohibited').map((s) => ({ ...s, d })));
  const clash = store.open().find((c) => c.rule === 'CATEGORY_CLASH');
  return html`<article class="screen">
    ${head('What brands are owed, and until when', `${plural(items.length, 'date')} across ${plural(brands.length, 'signed brand deal')}, soonest first.`)}
    <section aria-labelledby="h-limits"><h2 id="h-limits">Sponsors you cannot use</h2>
      <ul class="rows plain">${limits.map((s) => html`<li><div>
        <p class="row-title">No ${categoryLabel(s.category)} sponsors on ${describeScope(s.scope)}</p>
        <p>${formatRange(s)}. ${s.d.status === 'draft' ? `Applies if the ${s.d.counterparty} deal is signed` : `Set by the signed ${s.d.counterparty} deal`}, clause ${s.clauseId}.</p>
        <p>${clash ? html`${mark(false, `Conflicts with ${store.deal(clash.otherDealId).counterparty}`)} from ${formatRange(clash.overlap)}. <a href="#/deal-room">See the fixes</a>` : mark(true, 'No brand deal breaks this limit')}</p>
      </div></li>`)}</ul></section>
    <section aria-labelledby="h-brand"><h2 id="h-brand">Deliverables, usage rights and renewals</h2>
      <ol class="rows wide-date">${items.map((x) => html`<li><time datetime="${x.date}">${formatDate(x.date, { short: true })}</time><div><p class="row-title">${x.title}</p><p class="note">${x.d.counterparty}, clause ${x.clauseId}. ${x.note}.</p></div><span>${x.kind}</span></li>`)}</ol></section>
  </article>`;
}

const PAY = { paid: ['✓', 'Paid'], scheduled: ['→', 'Scheduled'], overdue: ['!', 'Overdue'], not_signed: ['○', 'Not signed'] };

export function finance(store) {
  const m = owed(store.deals);
  const { statement } = store.seed;
  const s = buildStatement(statement);
  const rate = (bps) => `${(bps / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  const cents = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const line = (label, value, cls = '') => html`<tr class="${cls}"><th scope="row">${label}</th><td>${value}</td></tr>`;
  const paid = s.participants.reduce((t, p) => t + p.amountCents, 0);
  return html`<article class="screen">
    ${head(m.overdue.items.length ? `${money(m.overdue.cents)} is overdue` : 'Nothing is overdue', `${money(m.scheduled.cents)} more is scheduled from signed deals.${m.unsigned.items.length ? ` ${money(m.unsigned.cents)} waits on a signature and is not counted.` : ''}`)}
    <section aria-labelledby="h-inv"><h2 id="h-inv">Invoices</h2>
      <table class="terms money"><thead><tr><th scope="col">Due</th><th scope="col">From</th><th scope="col">Status</th><th scope="col">Amount</th></tr></thead>
      <tbody>${invoices(store.deals).map((p) => html`<tr><td>${formatDate(p.due, { short: true })}</td><th scope="row">${p.deal.counterparty}<span class="note">${p.label}, clause ${p.clauseId}</span></th><td class="${p.status === 'paid' ? 'ok' : ''} ${p.status === 'overdue' ? 'strong' : ''}"><span class="glyph" aria-hidden="true">${PAY[p.status][0]}</span>${PAY[p.status][1]}</td><td>${money(p.amountCents)}</td></tr>`)}</tbody></table></section>
    <section aria-labelledby="h-st"><h2 id="h-st">${statement.title}</h2>
      <p class="lede">Costs come back first. Then each person is paid a share of what is left.</p>
      <div class="ledger">
        <table class="terms money"><caption>From gross to net</caption><tbody>
          ${statement.revenue.map((r) => line(r.source, cents(r.amountCents)))}
          ${line('Gross', cents(s.grossCents), 'sum')}
          ${line(`Distribution fee, ${rate(statement.distributionFeeBps)}`, `−${cents(s.feeCents)}`)}
          ${line('Costs recouped', `−${cents(s.recoupedCents)}`)}
          ${line('Net to share', cents(s.netCents), 'sum')}
        </tbody></table>
        <table class="terms money"><caption>Who gets the net</caption><tbody>
          ${s.participants.map((p) => line(`${p.name}, ${p.role.toLowerCase()}, ${rate(p.shareBps)}`, cents(p.amountCents)))}
          ${line(store.seed.meta.studio, cents(s.studioCents))}
          ${line('Total paid out', cents(paid + s.studioCents), 'sum')}
        </tbody></table>
      </div>
      <p class="check">${paid + s.studioCents === s.netCents ? html`${mark(true, 'It reconciles to the cent.')} ${cents(paid)} to collaborators and ${cents(s.studioCents)} to the studio equals the net of ${cents(s.netCents)}.` : mark(false, 'The shares do not add up to the net.')} ${s.carriedForwardCents ? `${cents(s.carriedForwardCents)} of costs carries forward.` : 'No costs carry forward.'}</p>
    </section>
  </article>`;
}

/** The first later day every rule allows, or null when waiting does not help. */
export function firstClear(item, store) {
  let { date } = item;
  for (let i = 0; i < 20; i++) {
    const r = checkPublication({ ...item, date }, store.deals, store.seed.assets);
    if (r.status === 'clear') return date;
    if (r.reasons.some((x) => !x.clearFrom)) return null;
    date = r.reasons.map((x) => x.clearFrom).sort().at(-1);
  }
  return null;
}

function post(item, store) {
  const asset = store.seed.assets.find((a) => a.id === item.assetId);
  const r = checkPublication(item, store.deals, store.seed.assets);
  const draft = store.deal(DRAFT_ID);
  const pending = draft.status === 'draft';
  const usesDraft = pending && (item.usesRightsFrom === DRAFT_ID || r.reasons.some((x) => x.dealId === DRAFT_ID));
  const next = r.status === 'blocked' ? firstClear(item, store) : null;
  const expired = r.reasons.find((x) => x.lastClear);
  const sponsor = item.sponsorCategory && next ? store.deals.flatMap((d) => d.sponsorRights.filter((s) => s.type === 'granted' && s.category === item.sponsorCategory && s.end < next).map((s) => ({ ...s, d })))[0] : null;
  return html`<li class="post">
    <p class="post-length">${asset.kind === 'clip' ? html`<b>${asset.seconds}</b> seconds` : asset.title}</p>
    <h3>${item.title}</h3>
    <p class="note">${capital(mediaLabel(item.media))}, ${formatDate(item.date)}</p>
    <p class="post-status">${mark(r.status === 'clear', r.status === 'clear' ? 'Clear to post' : 'Blocked')}${usesDraft || (pending && asset.kind === 'clip') ? ` if the ${draft.counterparty} deal is signed` : ''}</p>
    ${r.reasons.map((x) => html`<p>${x.explanation}${x.clauseId ? ` Clause ${x.clauseId}.` : ''}</p>`)}
    ${r.status === 'blocked' ? html`<p>${next ? html`<strong>First clear date ${formatDate(next)}.</strong>` : html`<strong>No later date is clear.</strong> ${expired ? `Post by ${formatDate(expired.lastClear)} or renew with ${store.deal(expired.dealId).counterparty}.` : ''}`}${sponsor ? ` The ${sponsor.d.counterparty} sponsorship ends ${formatDate(sponsor.end)}, before that date, so waiting does not save the read.` : ''}</p>` : ''}
  </li>`;
}

export function production(store) {
  const { publications, assets } = store.seed;
  const kind = (p) => assets.find((a) => a.id === p.assetId).kind;
  const clips = publications.filter((p) => kind(p) === 'clip');
  const rest = publications.filter((p) => kind(p) !== 'clip');
  const draft = store.deal(DRAFT_ID);
  const pending = draft.status === 'draft';
  const n = publications.filter((p) => checkPublication(p, store.deals, assets).status === 'blocked').length;
  const todo = store.deals.flatMap((d) => d.obligations.filter((o) => o.owner === 'Production' && !o.done).map((o) => ({ ...o, d }))).sort((a, b) => (a.due < b.due ? -1 : 1));
  return html`<article class="screen">
    ${head(`${n} of ${publications.length} planned posts ${n === 1 ? 'is' : 'are'} blocked`, `Every post is checked against every deal before it goes out.${pending ? ` The ${draft.counterparty} draft is included as a preview.` : ` The signed ${draft.counterparty} deal is included.`}`)}
    <section aria-labelledby="h-clips"><h2 id="h-clips">Same day, two clips, two answers</h2>
      <p class="lede">${draft.counterparty} ${pending ? 'would cover' : 'covers'} any clip of ${draft.grants[0].scope.minClipSeconds} seconds or longer. A shorter one is yours to post.</p>
      <ul class="posts pair">${clips.map((p) => post(p, store))}</ul></section>
    <section aria-labelledby="h-posts"><h2 id="h-posts">Other planned posts</h2><ul class="posts pair">${rest.map((p) => post(p, store))}</ul></section>
    <section aria-labelledby="h-due"><h2 id="h-due">Deliveries</h2>
      <ol class="rows wide-date">${todo.map((o) => html`<li><time datetime="${o.due}">${formatDate(o.due, { short: true })}</time><div><p class="row-title">${o.label}</p><p class="note">${o.d.counterparty}, clause ${o.clauseId}</p></div><span>${o.d.status === 'draft' ? 'If signed' : 'Due'}</span></li>`)}</ol></section>
  </article>`;
}

export function activity(store) {
  const { log } = store;
  return html`<article class="screen">
    ${head('What you did, in order', 'Every confirmation, request, agreement and signature lands here. This is the audit trail.')}
    <section aria-label="Log">${log.length ? html`<ol class="rows log">${log.map((e) => html`<li><span class="log-n">${e.n}</span><div><p class="row-title">${e.action}</p><p>${e.text}</p></div><time datetime="${e.date}">${formatDate(e.date, { short: true })}</time></li>`)}</ol>`
      : html`<p>Nothing has happened yet. <a href="#/intake">Confirm a contract reading</a> or <a href="#/deal-room">ask for a fix</a> and it will show up here.</p>`}</section>
    <p class="note">The date is the demo's own date, and the log clears when you reset or reload.</p>
  </article>`;
}
