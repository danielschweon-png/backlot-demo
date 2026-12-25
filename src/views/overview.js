import { html } from '../html.js';
import { APP_NAME, DRAFT_ID, HORIZON_DAYS } from '../config.js';
import { getDeadlines } from '../engine/index.js';
import { addDays, formatDate, formatRange } from '../engine/dates.js';
import { money, plural, countWord, seasonName } from '../format.js';
import { inTerritories } from '../engine/labels.js';
import { owed } from '../money.js';

const flag = (state) => (state === 'overdue' ? html`<strong class="late"><span class="glyph" aria-hidden="true">!</span>Overdue</strong>` : '');

function band(store) {
  const draft = store.deal(DRAFT_ID);
  const left = store.cases().filter((c) => c.status !== 'agreed');
  const pay = draft.payments[0];
  const signed = draft.status === 'signed';
  const headline = signed ? 'Nothing is waiting for a signature'
    : left.length ? `One deal is waiting for signature and it has ${countWord(left.length).toLowerCase()} ${left.length === 1 ? 'conflict' : 'conflicts'}`
      : 'One deal is waiting for signature and it is clear to sign';
  return html`<header class="band band-overview">
    <h1 id="page-title" tabindex="-1">${headline}</h1>
    <p class="band-sub">${signed
      ? `You signed the ${draft.name} with ${draft.counterparty} on ${formatDate(draft.signedOn)}. ${money(pay.amountCents)} is due ${formatDate(pay.due)}.`
      : `${draft.counterparty} wants ${seasonName(draft)} ${inTerritories(draft.grants[0].territories)} for ${money(pay.amountCents)}. ${left.length ? `${APP_NAME} checked the draft against every deal you already signed and found promises that collide.` : 'Every signed deal has been checked and no promises collide.'}`}</p>
    <div class="actions">
      <a class="btn btn-main" href="#/deal-room">${signed ? 'See the signed deal' : left.length ? `See the ${left.length === 1 ? 'conflict' : 'conflicts'}` : 'Go and sign it'}</a>
      <button class="btn btn-on-ink" id="start-tour" data-action="tour" data-id="0">New here? Take the guided tour</button>
      ${signed ? '' : html`<a class="btn btn-text" href="#/intake">See how the draft was read</a>`}
    </div>
  </header>`;
}

export function overview(store) {
  const { today } = store.seed.meta;
  const last = addDays(today, HORIZON_DAYS);
  const list = getDeadlines(store.deals, today, HORIZON_DAYS);
  const m = owed(store.deals);
  const soon = m.scheduled.items.filter((p) => p.due <= last);
  return html`<article>
    ${band(store)}
    <div class="split">
      <section aria-labelledby="h-next">
        <h2 id="h-next">The next ${HORIZON_DAYS} days</h2>
        <p class="note">${formatRange({ start: today, end: last })}, from signed deals only. Late items stay at the top.</p>
        <ol class="rows">${list.map((x) => html`<li>
          <time datetime="${x.date}">${formatDate(x.date, { year: false })}</time>
          <div><p class="row-title">${x.label} ${flag(x.state)}</p><p class="note">${x.counterparty}${x.owner ? `, ${x.owner}` : ''}, clause ${x.clauseId}</p></div>
          <span class="amount">${x.amountCents ? money(x.amountCents) : ''}</span>
        </li>`)}</ol>
      </section>
      <section aria-labelledby="h-money">
        <h2 id="h-money">Money</h2>
        <dl class="sums">
          <div><dt>Overdue</dt><dd>${money(m.overdue.cents)}</dd><dd class="note">${m.overdue.items.map((p) => `${p.deal.counterparty}, since ${formatDate(p.due)}`).join('. ')}</dd></div>
          <div><dt>Due in the next ${HORIZON_DAYS} days</dt><dd>${money(soon.reduce((t, p) => t + p.amountCents, 0))}</dd><dd class="note">${soon.map((p) => `${p.deal.counterparty}, ${formatDate(p.due, { year: false })}`).join('. ')}</dd></div>
          ${m.unsigned.items.map((p) => html`<div><dt>Waiting on a signature</dt><dd>${money(p.amountCents)}</dd><dd class="note">${p.deal.counterparty}, if signed. Not counted above.</dd></div>`)}
        </dl>
        <p><a href="#/finance">See ${plural(store.deals.flatMap((d) => d.payments).length, 'invoice')} in Finance</a></p>
      </section>
    </div>
  </article>`;
}
