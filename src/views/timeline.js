import { html } from '../html.js';
import { toDay, addDays, formatRange, formatDate, daysInclusive } from '../engine/dates.js';
import { categoryLabel } from '../engine/labels.js';
import { plural } from '../format.js';

const monthStart = (s) => `${s.slice(0, 7)}-01`;
const nextMonth = (s) => monthStart(addDays(monthStart(s), 31));

/** One month of room before the overlap, and through the end of the last month either rule touches. */
function axisFor(conflict) {
  const start = monthStart(addDays(monthStart(conflict.overlap.start), -1));
  const ends = conflict.parties.filter((p) => p.role !== 'grant').map((p) => p.end);
  const end = nextMonth([conflict.overlap.end, ...ends].sort().at(-1));
  const months = [];
  for (let m = start; m < end; m = nextMonth(m)) months.push(m);
  return { start, end, months };
}

const ROLE = {
  exclusivity: () => 'nobody else may show it',
  grant: () => 'may show it',
  bar: (c) => `no ${c} sponsor`,
  sponsor: (c) => `${c} sponsor`,
};

export function timeline(item, store, assetsLabel) {
  const { conflict, lanes, shared } = item;
  const axis = axisFor(conflict);
  const span = toDay(axis.end) - toDay(axis.start);
  const pct = (day) => Math.min(100, Math.max(0, ((day - toDay(axis.start)) / span) * 100));
  const box = ({ start, end }) => ({ left: pct(toDay(start)), width: pct(toDay(end) + 1) - pct(toDay(start)) });
  const place = (b) => `left:${b.left.toFixed(3)}%;width:${b.width.toFixed(3)}%`;
  const was = box(conflict.overlap);
  const hatch = shared ? box(shared) : { left: was.left + was.width, width: 0 };

  const category = (l) => categoryLabel(store.deal(l.dealId).sponsorRights.find((r) => r.id === l.sourceId)?.category ?? '');

  return html`<figure class="timeline">
    <figcaption class="timeline-title">${assetsLabel}, by date</figcaption>
    <div class="tl-plot">
      <div class="tl-axis" aria-hidden="true">
        ${axis.months.map((m) => html`<span style="left:${pct(toDay(m)).toFixed(3)}%">${formatDate(m, { short: true }).slice(0, 3)}</span>`)}
      </div>
      <div class="tl-hatch" data-bar="${item.id}-hatch" style="${place(hatch)}" aria-hidden="true"></div>
      ${lanes.map((l, i) => {
        const b = l.covers ? box(l) : { left: box(l.was).left, width: 0 };
        return html`<div class="tl-lane">
          <p class="tl-label"><span><strong>${store.deal(l.dealId).counterparty}</strong>, ${ROLE[l.role](category(l))}</span><span class="tl-dates">${l.covers ? formatRange(l, { short: true }) : 'No longer covers this content'}</span></p>
          <div class="tl-track"><div class="tl-bar tl-bar-${i}" data-bar="${item.id}-${i}" style="${place(b)}"></div></div>
        </div>`;
      })}
    </div>
    <p class="tl-result ${shared ? 'is-conflict' : 'is-clear'}">${shared
      ? html`<span class="glyph" aria-hidden="true">✕</span> ${plural(daysInclusive(shared.start, shared.end), 'day')} in conflict, ${formatRange(shared)}`
      : html`<span class="glyph" aria-hidden="true">✓</span> No days in conflict`}</p>
  </figure>`;
}
