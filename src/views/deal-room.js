import { html } from '../html.js';
import { DRAFT_ID } from '../config.js';
import { formatDate, formatRange, daysInclusive } from '../engine/dates.js';
import { describeAssets, inTerritories, joinWords, mediaLabel, categoryLabel } from '../engine/labels.js';
import { money, plural, countWord, dealTerms, territories, capital, changeText, lostSeason, seasonName } from '../format.js';
import { markClause } from '../clauses.js';
import { timeline } from './timeline.js';

const STATUS = {
  open: ['✕', 'Open'], requested: ['→', 'Requested'], agreed: ['✓', 'Agreed'],
};
export const statusTag = (s) => html`<span class="status status-${s}"><span class="glyph" aria-hidden="true">${STATUS[s][0]}</span> ${STATUS[s][1]}</span>`;

const total = (deal) => deal.payments.reduce((t, p) => t + p.amountCents, 0);

/** The words for each rule. Names, dates and amounts all come from the data. */
export function story(item, store) {
  const [holder, other] = item.conflict.parties.map((p) => store.deal(p.dealId));
  if (item.conflict.rule === 'EXCLUSIVITY_OVERLAP') {
    const power = holder.contract.find((c) => /withhold payment/i.test(c.text));
    return {
      headline: power ? `Sign this today and ${holder.counterparty} can withhold ${money(total(holder))}` : `Sign this today and you break ${holder.counterparty}'s exclusivity`,
      title: `${other.counterparty} can already show the season ${holder.counterparty} wants to itself`,
      stake: `${money(total(holder))} from ${holder.counterparty}`,
      why: power ? `Clause ${power.id} of the ${holder.counterparty} draft lets it hold back the fee while you are in breach.` : '',
    };
  }
  const category = categoryLabel(store.deal(item.conflict.dealId).sponsorRights[0]?.category ?? '');
  return {
    headline: `Sign this today and ${other.counterparty}'s ${money(total(other))} sponsorship breaks ${holder.counterparty}'s terms`,
    title: `${other.counterparty} was promised a season where ${holder.counterparty} allows no ${category} sponsor`,
    stake: `${money(total(other))} from ${other.counterparty}`,
    why: `You would owe ${other.counterparty} sponsorship that ${holder.counterparty} does not allow.`,
  };
}

function clauseBlock(item, { dealId, clauseId }, store) {
  const d = store.deal(dealId);
  const clause = d.contract.find((c) => c.id === clauseId);
  const changed = item.status === 'agreed' && item.chosen.dealId === dealId;
  return html`<div class="clause">
    <h3>${d.counterparty}, ${d.status === 'draft' ? 'draft' : `signed ${formatDate(d.signedOn)}`}</h3>
    <blockquote><p>${markClause(dealId, clause)}</p></blockquote>
    <p class="cite">Clause ${clause.id}, ${clause.heading}</p>
    ${changed ? html`<p class="amended"><span class="glyph" aria-hidden="true">✓</span> Change agreed. ${changeText(item.chosen)}.</p>` : ''}
  </div>`;
}

const RULE_WORDS = {
  EXCLUSIVITY_OVERLAP: 'If one deal promises that nobody else may show something, no other deal may cover the same content, in a shared territory, on a shared day, in a medium the promise covers.',
  CATEGORY_CLASH: 'If one deal bars a kind of sponsor, no other deal may promise that sponsor on the same content on the same days.',
};
const ROLE_NAME = { exclusivity: 'exclusivity', grant: 'license', bar: 'sponsor restriction', sponsor: 'sponsorship' };

function whyPanel(item, store) {
  const { conflict } = item;
  const { grants: [g] } = store.deal(conflict.otherDealId);
  return html`<details class="why" data-keep="why-${item.id}">
    <summary>Why was this flagged?</summary>
    <p>${RULE_WORDS[conflict.rule]}</p>
    <dl class="facts">
      ${conflict.parties.map((p) => html`<div><dt>${store.deal(p.dealId).counterparty} ${ROLE_NAME[p.role]}</dt><dd>${formatRange(p)}</dd></div>`)}
      <div><dt>Days they share</dt><dd>${formatRange(conflict.overlap)}, ${plural(daysInclusive(conflict.overlap.start, conflict.overlap.end), 'day')}</dd></div>
      <div><dt>Content they share</dt><dd>${describeAssets(conflict.assetIds, store.seed.assets)}</dd></div>
      <div><dt>Where</dt><dd>${territories(conflict.territories)}</dd></div>
      ${conflict.rule === 'EXCLUSIVITY_OVERLAP' && g ? html`<div><dt>Media</dt><dd>The exclusivity covers every medium, which includes ${joinWords(g.media.map(mediaLabel))}</dd></div>` : ''}
    </dl>
    <p class="note">These are the dates as first found. The check is a set of plain rules, not AI, and it runs in your browser. Reading the contracts is simulated in this demo.</p>
  </details>`;
}

/** What is still owed under the contract a fix would change. */
function stillOwed(a, store) {
  const d = store.deal(a.dealId);
  const seasons = a.patch[Object.keys(a.patch).find((k) => k.endsWith('scope.seasons'))];
  const orphan = seasons ? d.obligations.filter((o) => !o.done && lostSeason(o, [seasons])) : [];
  const owed = d.payments.filter((p) => p.status !== 'paid')
    .map((p) => `${money(p.amountCents)} ${p.status === 'overdue' ? `overdue since ${formatDate(p.due, { year: false })}` : `due ${formatDate(p.due, { year: false })}`}`);
  return html`<p class="note">${d.counterparty} ${d.status === 'draft' ? 'would owe' : 'still owes'} you ${joinWords(owed)}.${orphan.map((o) => html` The contract also promises ${o.label[0].toLowerCase() + o.label.slice(1)} (clause ${o.clauseId}), so settle that in the same amendment.`)}</p>`;
}

function fixes(item, store) {
  const { chosen, status, options } = item;
  if (status === 'agreed') {
    return html`<div class="fix-done"><p tabindex="-1" id="fix-${item.id}"><span class="glyph" aria-hidden="true">✓</span> <strong>${chosen.needsConsentFrom} agreed.</strong> ${changeText(chosen)}. The check ran again and this conflict is gone.</p></div>`;
  }
  if (status === 'requested') {
    return html`<div class="fix-wait">
      <p><strong>Waiting for ${chosen.needsConsentFrom}.</strong> ${changeText(chosen)}. Nothing changes until they agree.</p>
      <div class="actions">
        <button class="btn btn-demo" id="fix-${item.id}" data-action="agree" data-id="${chosen.id}">Simulate their reply</button>
        <button class="btn btn-text" data-action="withdraw" data-id="${chosen.id}">Take back the request</button>
      </div>
      <p class="note">Demo control. In real use ${chosen.needsConsentFrom} would answer.</p>
    </div>`;
  }
  return html`<ul class="fixes">${options.map((a, i) => {
    const p = store.preview(a);
    return html`<li>
      <div>
        <p class="fix-label">${a.label}</p>
        <p>${p.clears ? 'Tested against every deal. Clears this conflict' : 'Tested against every deal. Does not clear this conflict'} and ${p.adds ? `adds ${plural(p.adds, 'new one')}` : 'creates no new one'}.</p>
        ${stillOwed(a, store)}
      </div>
      <button class="btn btn-main" ${i === 0 ? html`id="fix-${item.id}"` : ''} data-action="request" data-id="${a.id}">Ask ${a.needsConsentFrom} to agree</button>
    </li>`;
  })}</ul>`;
}

function conflictSection(item, index, store) {
  const { conflict, options } = item;
  const s = story(item, store);
  const done = item.status === 'agreed';
  const [holder, other] = conflict.parties.map((p) => store.deal(p.dealId).counterparty);
  const label = describeAssets(conflict.assetIds, store.seed.assets);
  return html`<section class="conflict" id="${item.id}" aria-labelledby="h-${item.id}">
    <header>
      ${statusTag(item.status)}
      <h2 id="h-${item.id}" tabindex="-1">${done ? `${other} and ${holder} no longer conflict` : s.title}</h2>
      ${done ? '' : html`<p class="lede">${s.why}</p>`}
    </header>
    <div class="clauses">${conflict.clauses.map((c) => clauseBlock(item, c, store))}</div>
    ${timeline(item, store, label)}
    <div class="fix">
      <h3>${item.status === 'open' && options.length > 1 ? `${countWord(options.length)} ways to fix it` : 'The fix'}</h3>
      ${fixes(item, store)}
    </div>
    ${whyPanel(item, store)}
  </section>`;
}

const partiesNeeded = (cases) => joinWords(cases.filter((c) => c.status !== 'agreed')
  .map((c) => (c.chosen ? c.chosen.needsConsentFrom : c.options.map((o) => o.needsConsentFrom).join(' or '))));

function band(cases, draft, store) {
  const left = cases.filter((c) => c.status !== 'agreed');
  const pay = draft.payments[0];
  const signedCount = store.deals.filter((d) => d.status === 'signed' && d.id !== draft.id).length;
  const signed = draft.status === 'signed';
  const headline = left.length ? story(left[0], store).headline : signed ? `Signed. ${money(pay.amountCents)} is due ${formatDate(pay.due)}` : 'Clear to sign';
  const sub = left.length
    ? `${countWord(left.length)} ${left.length === 1 ? 'conflict' : 'conflicts'} with deals you already signed. ${left.length === 1 ? 'It needs' : 'Both need'} a fix before anyone signs.`
    : signed ? `${draft.counterparty} has ${seasonName(draft)} to itself from ${formatRange(draft.grants[0].exclusivity)}.`
      : `Checked against all ${signedCount} signed deals. No conflicts are left, and ${money(pay.amountCents)} is payable by ${formatDate(pay.due)}.`;
  return html`<header class="band ${left.length ? '' : 'band-clear'}">
    <p class="band-deal">${draft.name} with ${draft.counterparty}<span>${signed ? `Signed ${formatDate(draft.signedOn)}` : 'Draft, not signed'}</span></p>
    <h1 id="page-title" tabindex="-1">${left.length ? '' : html`<span class="glyph" aria-hidden="true">✓</span> `}${headline}</h1>
    <p class="band-sub">${sub}</p>
    <ol class="stakes">${cases.map((c) => {
      const s = story(c, store);
      const other = store.deal(c.conflict.otherDealId);
      return html`<li>
        <div class="stake-name">${statusTag(c.status)}<button class="link" data-action="jump" data-id="${c.id}">Conflict with ${other.counterparty}</button></div>
        <dl>
          <div><dt>${c.status === 'agreed' ? 'Was at stake' : 'At stake'}</dt><dd>${s.stake}</dd></div>
          <div><dt>Content</dt><dd>${describeAssets(c.conflict.assetIds, store.seed.assets)}</dd></div>
          <div><dt>Dates</dt><dd>${formatRange(c.conflict.overlap)}</dd></div>
          <div><dt>Where</dt><dd>${capital(inTerritories(c.conflict.territories).replace(/^in (the )?/, ''))}</dd></div>
        </dl>
      </li>`;
    })}</ol>
  </header>`;
}

function signBar(cases, draft) {
  const left = cases.filter((c) => c.status !== 'agreed');
  if (draft.status === 'signed') {
    return html`<div class="signbar"><p tabindex="-1" id="sign-status"><span class="ok"><span class="glyph" aria-hidden="true">✓</span> Signed</span> ${formatDate(draft.signedOn)}</p><a class="btn btn-quiet" href="#/deal-room/memo">Open the deal memo</a></div>`;
  }
  return html`<div class="signbar">
    <p id="sign-reason">${left.length
      ? html`<strong>Signing is off.</strong> ${plural(left.length, 'conflict')} left.<span class="wide"> Needs a yes from ${partiesNeeded(cases)}.</span>`
      : html`<span class="ok"><span class="glyph" aria-hidden="true">✓</span> Clear to sign.</span> No conflicts are left.`}</p>
    <button class="btn ${left.length ? 'btn-off' : 'btn-main'}" id="sign" data-action="sign" aria-describedby="sign-reason" ${left.length ? html`aria-disabled="true"` : ''}>Sign the ${draft.counterparty} deal</button>
  </div>`;
}

const termsTable = (draft) => html`<table class="terms">
  <thead><tr><th scope="col">Term</th><th scope="col">What it says</th><th scope="col">Clause</th></tr></thead>
  <tbody>${dealTerms(draft).map((t) => html`<tr><th scope="row">${t.label}</th><td>${t.value}</td><td>${t.clauseId}</td></tr>`)}</tbody>
</table>`;

export function dealRoom(store) {
  const draft = store.deal(DRAFT_ID);
  const cases = store.cases();
  return html`<article class="room">
    ${band(cases, draft, store)}
    ${cases.map((c, i) => conflictSection(c, i, store))}
    <section class="room-terms" aria-labelledby="h-terms">
      <div class="section-head"><h2 id="h-terms">Terms of the ${draft.counterparty} deal</h2><a href="#/deal-room/memo">Open the printable deal memo</a></div>
      ${termsTable(draft)}
      <p class="terms-note">Is that much exclusivity normal? <a href="#/precedents">Compare it with sample deals</a></p>
    </section>
    ${signBar(cases, draft)}
  </article>`;
}

export function dealMemo(store) {
  const draft = store.deal(DRAFT_ID);
  const cases = store.cases();
  const { meta } = store.seed;
  return html`<article class="memo">
    <div class="memo-tools"><a href="#/deal-room">Back to the deal room</a><button class="btn btn-quiet" data-action="print">Print this memo</button></div>
    <p class="memo-mark">Draft for counsel review</p>
    <h1 id="page-title" tabindex="-1">${draft.name}</h1>
    <p class="lede">${meta.studio} and ${draft.counterparty}. Prepared ${formatDate(meta.today)}. ${draft.status === 'signed' ? `Signed ${formatDate(draft.signedOn)}.` : 'Not signed.'}</p>
    <h2>Terms</h2>
    ${termsTable(draft)}
    <h2>Conflicts with signed deals</h2>
    ${cases.map((c) => html`<div class="memo-conflict">
      <h3>${store.deal(c.conflict.otherDealId).counterparty} ${statusTag(c.status)}</h3>
      <p>${c.conflict.explanation}</p>
      <p>${c.status === 'agreed' ? `Resolved. ${c.chosen.needsConsentFrom} agreed to this change. ${changeText(c.chosen)}.`
        : c.status === 'requested' ? `Waiting for ${c.chosen.needsConsentFrom}. ${changeText(c.chosen)}.`
          : `Not resolved. ${c.options.length > 1 ? 'Possible fixes are' : 'The proposed fix is'} listed in the deal room.`}</p>
    </div>`)}
    <p class="note">Demo document with invented data. The contract reading is simulated. Not legal advice.</p>
  </article>`;
}

export function signDialog(store) {
  const d = store.deal(DRAFT_ID);
  const p = d.payments[0];
  const o = d.obligations[0];
  return html`<h2 id="dialog-title">Sign the ${d.name} with ${d.counterparty}?</h2>
    <p>${d.counterparty} gets ${describeScopeLine(d)} and pays ${money(p.amountCents)} by ${formatDate(p.due)}. You must ${o.label[0].toLowerCase() + o.label.slice(1)} by ${formatDate(o.due)}.</p>
    <p class="note">This is a demo signature. Nothing is sent to anyone.</p>
    <div class="actions"><button class="btn btn-main" data-action="confirm-sign">Sign the deal</button><button class="btn btn-text" data-action="close-dialog">Not yet</button></div>`;
}
const describeScopeLine = (d) => `${seasonName(d)} ${inTerritories(d.grants[0].territories)}`;
