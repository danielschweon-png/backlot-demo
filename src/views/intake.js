import { html } from '../html.js';
import { DRAFT_ID, SURE } from '../config.js';
import { plural, countWord } from '../format.js';

const percent = (n) => `${Math.round(n * 100)}% confidence`;
export const contracts = (store) => store.seed.deals.filter((d) => d.extraction.length);

function field(f, i, ui, saved) {
  const on = ui.field === i || (ui.field === null && ui.clauseId === f.clauseId);
  const low = f.confidence < SURE;
  return html`<li class="field ${on ? 'is-on' : ''}">
    <button class="field-pick" id="field-${i}" data-action="pick-field" data-id="${i}" aria-pressed="${on}">
      <span class="field-label">${f.label}</span>
      <span class="field-value">${f.value}</span>
      <span class="note">Clause ${f.clauseId}, ${percent(f.confidence)}</span>
    </button>
    ${on ? html`<p class="field-quote"><q>${ui.quote(f.clauseId)}</q></p>` : ''}
    ${low ? html`<p class="field-note"><strong><span class="glyph" aria-hidden="true">?</span>Check this one.</strong> ${f.note}</p>` : ''}
    ${ui.editing === i
      ? html`<form class="field-edit" data-submit="save-field" data-id="${i}">
          <label for="edit-${i}">New value for ${f.label.toLowerCase()}</label>
          <input id="edit-${i}" name="value" value="${f.value}" required maxlength="160" autocomplete="off">
          <div class="actions"><button class="btn btn-quiet">Save and confirm</button><button type="button" class="btn btn-text" data-action="cancel-edit" data-id="${i}">Cancel</button></div>
        </form>`
      : f.confirmed
        ? html`<p class="field-state"><span class="ok"><span class="glyph" aria-hidden="true">✓</span>${f.edited ? 'Edited and confirmed' : 'Confirmed'}</span>${saved ? '' : html` <button class="btn btn-text" id="edit-btn-${i}" data-action="edit-field" data-id="${i}" aria-label="Edit ${f.label.toLowerCase()}">Edit</button>`}</p>`
        : html`<div class="field-actions"><button class="btn btn-quiet" id="confirm-${i}" data-action="confirm-field" data-id="${i}" aria-label="Confirm ${f.label.toLowerCase()}">Confirm</button><button class="btn btn-text" id="edit-btn-${i}" data-action="edit-field" data-id="${i}" aria-label="Edit ${f.label.toLowerCase()}">Edit</button></div>`}
  </li>`;
}

function saveBar(deal, r, store) {
  const left = r.fields.filter((f) => !f.confirmed).length;
  if (r.saved) {
    const open = deal.id === DRAFT_ID ? store.cases().filter((c) => c.status !== 'agreed').length : 0;
    return html`<div class="signbar"><p id="save-status" tabindex="-1"><span class="ok"><span class="glyph" aria-hidden="true">✓</span>Saved.</span> ${
      deal.id !== DRAFT_ID ? 'This deal is already part of every check.'
        : open ? `The check found ${countWord(open).toLowerCase()} ${open === 1 ? 'conflict' : 'conflicts'} with signed deals.` : 'The check found no conflicts.'}</p>
      <a class="btn btn-main" href="#/deal-room">Go to the deal room</a></div>`;
  }
  return html`<div class="signbar">
    <p id="save-status" tabindex="-1">${left ? html`<strong>${r.fields.length - left} of ${r.fields.length} confirmed.</strong><span class="wide"> Nothing saves until every field is confirmed.</span>` : html`<span class="ok"><span class="glyph" aria-hidden="true">✓</span>All ${r.fields.length} confirmed.</span>`}</p>
    <button class="btn ${left ? 'btn-off' : 'btn-main'}" id="save-reading" data-action="save-reading" aria-describedby="save-status" ${left ? html`aria-disabled="true"` : ''}>Save this reading</button>
  </div>`;
}

export function intake(store, { intake: ui }) {
  const deal = store.deal(ui.dealId);
  const r = store.reading(deal.id);
  const sure = r.fields.filter((f) => !f.confirmed && f.confidence >= SURE).length;
  const unread = ui.clauseId && !r.fields.some((f) => f.clauseId === ui.clauseId);
  const view = { ...ui, quote: (id) => deal.contract.find((c) => c.id === id).text };
  return html`<article class="screen">
    <header class="screen-head">
      <h1 id="page-title" tabindex="-1">Check what was read from the contract</h1>
      <p class="lede">Every field sits beside the clause it came from. Confirm each one before it counts.</p>
      <p class="plain-note"><strong>This reading is simulated.</strong> The fields and confidence scores were written ahead of time for this demo. Uploads are off, so pick one of the sample contracts.</p>
    </header>
    <div class="picker" role="group" aria-label="Sample contracts">${contracts(store).map((d) => html`<button id="pick-${d.id}" data-action="pick-contract" data-id="${d.id}" aria-pressed="${d.id === deal.id}"><strong>${d.counterparty}</strong><span>${d.name}</span><span class="note">${store.reading(d.id).saved ? '✓ Saved' : store.deal(d.id).status === 'draft' ? 'Draft' : 'Signed'}</span></button>`)}</div>
    <div class="reader">
      <section class="contract" aria-labelledby="h-contract">
        <h2 id="h-contract">${deal.counterparty} contract</h2>
        <p class="note">Select a clause to see what was read from it.</p>
        ${deal.contract.map((c) => html`<button class="contract-clause ${ui.clauseId === c.id ? 'is-on' : ''}" id="clause-${c.id}" data-action="pick-clause" data-id="${c.id}" aria-pressed="${ui.clauseId === c.id}">
          <span class="contract-head">${c.id}. ${c.heading}</span><span class="contract-text">${c.text}</span>
          ${unread && ui.clauseId === c.id ? html`<span class="note">No field was read from this clause.</span>` : ''}</button>`)}
      </section>
      <section aria-labelledby="h-fields">
        <h2 id="h-fields">Fields</h2>
        <p class="note">Editing changes this record and the activity log. It does not change the conflict check in this demo.</p>
        ${sure > 1 && !r.saved ? html`<button class="btn btn-quiet bulk" id="confirm-sure" data-action="confirm-sure">Confirm the ${plural(sure, 'clear reading')}</button>` : ''}
        <ul class="fields">${r.fields.map((f, i) => field(f, i, view, r.saved))}</ul>
      </section>
    </div>
    ${saveBar(deal, r, store)}
  </article>`;
}
