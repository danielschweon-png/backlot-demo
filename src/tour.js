// The guided tour. Each step names a screen, a place on it, and words that follow what the visitor has done.
import { html } from './html.js';
import { DRAFT_ID } from './config.js';
import { daysInclusive } from './engine/dates.js';
import { joinWords } from './engine/labels.js';
import { money, seasonName } from './format.js';

const names = (store) => {
  const draft = store.deal(DRAFT_ID);
  const [first, second] = store.cases();
  return { draft, first, second, a: store.deal(first.conflict.otherDealId).counterparty, b: store.deal(second.conflict.otherDealId).counterparty };
};

export const STEPS = [
  { path: 'overview', target: '.band', title: 'A deal is waiting',
    text: (s) => { const { draft } = names(s); return `You run business affairs at ${s.seed.meta.studio}. ${draft.counterparty} is offering ${money(draft.payments[0].amountCents)} for ${seasonName(draft)}.`; } },
  { path: 'intake', target: '.reader', title: 'The contract becomes fields you can check',
    text: (s) => (s.reading(DRAFT_ID).saved ? 'You confirmed and saved this reading.' : 'Each field sits beside its clause. The reading is simulated here. Confirm the fields, or keep going.') },
  { path: 'deal-room', target: '#exclusivity-overlap', title: 'Two promises collide',
    text: (s) => { const { draft, a } = names(s); const ex = draft.grants[0].exclusivity; return `${draft.counterparty} wants ${daysInclusive(ex.start, ex.end)} days to itself. ${a} already holds the same episodes. The marked words are the reason.`; } },
  { path: 'deal-room', target: '#exclusivity-overlap .timeline', title: 'Ask for the fix',
    text: (s) => { const { first, a } = names(s); return { open: `Below the dates, ask ${a} to agree. Then simulate their reply and watch the hatched days go.`, requested: 'Now press Simulate their reply and watch the hatched days go.', agreed: `${a} agreed. The check ran again and the overlap is gone.` }[first.status]; } },
  { path: 'deal-room', target: '#category-clash .timeline', title: 'Choose how to settle the second one',
    text: (s) => { const { draft, second, b } = names(s); return { open: `${b} has a promise ${draft.counterparty} will not allow. Either side can move. Pick one, then simulate the reply.`, requested: 'Now press Simulate their reply.', agreed: `${second.chosen?.needsConsentFrom} agreed. This one is settled too.` }[second.status]; } },
  { path: 'deal-room', target: '.band', title: 'Sign when it is clear',
    text: (s) => { const { draft } = names(s); return draft.status === 'signed' ? 'Signed. Every other screen now works from the final terms.' : s.canSign() ? 'No conflicts are left. The sign button at the bottom of the screen is on.' : 'The sign button at the bottom stays off until both conflicts are agreed.'; } },
  { path: 'rights', target: '.calendar', title: 'See the whole calendar',
    text: (s) => { const { draft, first } = names(s); return first.status === 'agreed' ? `${seasonName(draft)} now has no overlap. Every license sits on one calendar.` : `${seasonName(draft)} is still promised twice. Agree the fix in the deal room and the overlap leaves this screen.`; } },
  { path: 'production', target: '#h-clips', title: 'Everyone works from the same deal',
    text: (s) => { const lengths = s.seed.publications.map((p) => s.seed.assets.find((a) => a.id === p.assetId)).filter((a) => a.kind === 'clip').map((a) => `${a.seconds}`); return `Production sees why clips of ${joinWords(lengths)} seconds get different answers. Finance and Brand partnerships use the same terms.`; } },
];

export function tourBar(i, store, here) {
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return html`<div class="tour-words"><p class="note">Step ${i + 1} of ${STEPS.length}</p>
      <h2 id="tour-title" tabindex="-1">${step.title}</h2><p>${step.text(store)}</p></div>
    <div class="tour-actions">
      ${here ? '' : html`<button class="btn btn-quiet" id="tour-return" data-action="tour" data-id="${i}">Back to this step</button>`}
      ${i ? html`<button class="btn btn-text" id="tour-back" data-action="tour" data-id="${i - 1}">Previous</button>` : ''}
      <button class="btn ${here ? 'btn-solid' : 'btn-quiet'}" id="tour-next" ${last ? html`data-action="tour-end"` : html`data-action="tour" data-id="${i + 1}"`}>${last ? 'Finish' : 'Next'}</button>
      ${last ? '' : html`<button class="btn btn-text" id="tour-leave" data-action="tour-end">Leave the tour</button>`}
    </div>`;
}
