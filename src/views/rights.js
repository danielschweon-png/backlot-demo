import { html } from '../html.js';
import { GRID_FROM, GRID_TO } from '../config.js';
import { getAvails, resolveScope } from '../engine/index.js';
import { sharedIds, sharedTerritories, covers } from '../engine/scope.js';
import { toDay, addDays, formatDate, formatRange, overlapOf } from '../engine/dates.js';
import { MEDIA_CODES, TERRITORY_CODES, mediaLabel, territoryLabel, inTerritories, joinWords } from '../engine/labels.js';
import { capital, plural } from '../format.js';

/** Seasons, then the trailer, clips and shorts. */
export function groupsOf(assets) {
  const seasons = [...new Set(assets.filter((a) => a.kind === 'episode').map((a) => a.season))];
  const pick = (kind) => assets.filter((a) => a.kind === kind);
  return [
    ...seasons.map((s) => ({ id: `season-${s}`, title: `Season ${s}`, items: assets.filter((a) => a.kind === 'episode' && a.season === s) })),
    ...pick('trailer').map((a) => ({ id: a.id, title: a.title, items: [a] })),
    { id: 'clips', title: 'Clips', items: pick('clip') },
    { id: 'shorts', title: 'Shorts', items: pick('short') },
  ];
}

/** Grants on this content that pass the filters. */
function lanesFor(ids, { territory, media }, store) {
  return store.deals.flatMap((d) => d.grants.flatMap((g) => {
    const has = sharedIds(resolveScope(g.scope, store.seed.assets), ids);
    if (!has.length || (territory !== 'all' && !sharedTerritories(g.territories, [territory]).length)) return [];
    const holds = media === 'all' || g.media.includes(media);
    if (!holds && !(g.exclusivity && covers(g.exclusivity, [media]))) return [];
    const range = holds ? g : g.exclusivity;
    return [{
      id: g.id, name: d.counterparty, draft: d.status === 'draft', start: range.start, end: range.end, exclusivity: g.exclusivity,
      what: holds ? joinWords(g.media.map(mediaLabel)) : `keeps others off ${mediaLabel(media)}`,
      part: has.length < ids.length ? `${has.length} of ${ids.length}` : '',
    }];
  })).sort((a, b) => (a.start < b.start ? -1 : 1));
}

function clashesFor(ids, { territory, media }, store) {
  return store.open().filter((c) => {
    if (c.rule !== 'EXCLUSIVITY_OVERLAP' || !sharedIds(c.assetIds, ids).length) return false;
    if (territory !== 'all' && !sharedTerritories(c.territories, [territory]).length) return false;
    const grant = c.parties.find((p) => p.role === 'grant');
    return media === 'all' || store.deal(grant.dealId).grants.find((g) => g.id === grant.sourceId).media.includes(media);
  });
}

const from = toDay(GRID_FROM);
const span = toDay(GRID_TO) + 1 - from;
const place = (r) => {
  const left = Math.max(0, toDay(r.start) - from);
  const right = Math.min(span, toDay(r.end) + 1 - from);
  return `left:${((left / span) * 100).toFixed(3)}%;width:${(((right - left) / span) * 100).toFixed(3)}%`;
};
const at = (r) => `margin-left:${((Math.max(0, toDay(r.start) - from) / span) * 100).toFixed(3)}%`;

function months() {
  const out = [];
  for (let m = GRID_FROM; m <= GRID_TO; m = `${addDays(m, 31).slice(0, 7)}-01`) out.push(m);
  return out;
}
const lines = (labels) => months().map((m) => html`<span class="${m.slice(5, 7) === '01' ? 'is-year' : ''}" style="left:${(((toDay(m) - from) / span) * 100).toFixed(3)}%">${labels ? html`${m.slice(5, 7) === '01' ? html`<b>${m.slice(0, 4)}</b> ` : ''}${formatDate(m).slice(0, 3)}` : ''}</span>`);

function plot(ids, ui, store) {
  const lanes = lanesFor(ids, ui, store);
  const clashes = clashesFor(ids, ui, store);
  return html`<div class="g-plot"><div class="g-lines" aria-hidden="true">${lines(false)}</div>
    ${clashes.map((c) => html`<div class="g-hatch" style="${place(c.overlap)}" aria-hidden="true"></div>`)}
    ${lanes.length ? html`<ul>${lanes.map((l) => html`<li>
      <p class="g-label" style="${at(l)}"><strong>${l.name}</strong>, ${l.what}${l.part ? `, ${l.part}` : ''}${l.draft ? ', draft' : ''}<span class="sr">. ${formatRange(l)}.${l.exclusivity ? ` Exclusive ${formatRange(l.exclusivity)}.` : ''}</span></p>
      <div class="g-track"><div class="g-bar ${l.draft ? 'is-draft' : ''}" style="${place(l)}" title="${l.name}, ${formatRange(l)}"></div>
      ${l.exclusivity ? html`<div class="g-bar is-exclusive" style="${place(l.exclusivity)}" title="Exclusive, ${formatRange(l.exclusivity)}"></div>` : ''}</div>
    </li>`)}</ul>` : html`<p class="g-label g-free">Nothing licensed</p>`}
    ${clashes.map((c) => html`<p class="g-clash" style="${at(c.overlap)}"><span class="glyph" aria-hidden="true">✕</span><a href="#/deal-room">Conflict, ${formatRange(c.overlap, { short: true })}</a></p>`)}
  </div>`;
}

function grid(groups, ui, store) {
  return html`<div class="g-frame" data-scroll="grid" tabindex="0" role="region" aria-label="Rights by month, scrolls sideways">
    <table class="grid">
      <thead><tr><th scope="col">Content</th><th scope="col"><span class="sr">${formatRange({ start: GRID_FROM, end: GRID_TO })}</span><div class="g-lines g-months" aria-hidden="true">${lines(true)}</div></th></tr></thead>
      <tbody>${groups.map((g) => {
        const open = ui.open.includes(g.id);
        return html`<tr><th scope="row">${g.items.length > 1
          ? html`<button class="g-toggle" id="toggle-${g.id}" data-action="toggle-group" data-id="${g.id}" aria-expanded="${open}"><span aria-hidden="true">${open ? '−' : '+'}</span> ${g.title}</button>`
          : g.title}</th><td>${plot(g.items.map((a) => a.id), ui, store)}</td></tr>
          ${open ? g.items.map((a) => html`<tr class="g-child"><th scope="row">${a.kind === 'episode' ? a.title.split(', ')[1] : a.title}${a.kind === 'clip' ? html`<span class="note">${a.seconds} seconds</span>` : ''}</th><td>${plot([a.id], ui, store)}</td></tr>`) : ''}`;
      })}</tbody>
    </table>
  </div>`;
}

function list(groups, ui, store) {
  const g = groups.find((x) => x.id === ui.group);
  const ids = g.items.map((a) => a.id);
  const lanes = lanesFor(ids, ui, store);
  return html`<div class="g-list">
    <label for="f-group">Content</label>
    <select id="f-group" data-change="rights" name="group">${groups.map((x) => html`<option value="${x.id}" ${x.id === g.id ? html`selected` : ''}>${x.title}</option>`)}</select>
    ${clashesFor(ids, ui, store).map((c) => html`<p class="g-list-clash"><strong><span class="glyph" aria-hidden="true">✕</span>Conflict.</strong> ${joinWords(c.parties.map((p) => store.deal(p.dealId).counterparty))} overlap from ${formatRange(c.overlap)}. <a href="#/deal-room">See the fix</a></p>`)}
    ${lanes.length ? html`<ul class="rows">${lanes.map((l) => html`<li><div><p class="row-title">${l.name}${l.draft ? ', draft' : ''}</p><p>${capital(l.what)}${l.part ? `, ${l.part} pieces` : ''}</p><p class="note">${formatRange(l)}</p>${l.exclusivity ? html`<p class="note"><strong>Exclusive</strong> ${formatRange(l.exclusivity)}</p>` : ''}</div></li>`)}</ul>` : html`<p>Nothing licensed with these filters.</p>`}
  </div>`;
}

const options = (codes, label, value, all) => html`${all ? html`<option value="all">${all}</option>` : ''}${codes.map((c) => html`<option value="${c}" ${c === value ? html`selected` : ''}>${capital(label(c))}</option>`)}`;

/** The avails answer as a sentence. */
export function answer(q, store) {
  if (!q.start || !q.end) return { status: 'error', text: 'Choose a first and last day.' };
  if (q.end < q.start) return { status: 'error', text: 'The last day is before the first day. Change one of them.' };
  const { assets } = store.seed;
  const { title } = assets.find((a) => a.id === q.assetId);
  const r = getAvails(q, store.deals, assets);
  const where = `${mediaLabel(q.media)} ${inTerritories([q.territory])}`;
  if (r.status === 'available') return { status: r.status, text: `Yes. ${title} is free for ${where}, ${formatRange(q)}.` };
  const names = joinWords([...new Set(r.blockers.map((b) => store.deal(b.dealId).counterparty))]);
  if (r.status === 'licensed_non_exclusive') {
    const last = r.blockers.map((b) => b.end).sort().at(-1);
    return { status: r.status, text: `Yes, but not exclusively. ${names} already ${r.blockers.length > 1 ? 'have' : 'has'} ${title} for ${where} until ${formatDate(last)}.` };
  }
  let day = q.start;
  for (let next; (next = getAvails({ ...q, start: day, end: day }, store.deals, assets)).status === 'blocked';) day = addDays(next.blockers.map((b) => b.end).sort().at(-1), 1);
  if (day === q.start) day = addDays(r.blockers.map((b) => b.end).sort().at(-1), 1);
  const b = r.blockers[0];
  const draft = store.deal(b.dealId).status === 'draft';
  const clash = overlapOf(b, q);
  return { status: r.status, text: `No${draft ? `, not if the ${names} deal is signed` : ''}. ${names} ${draft ? 'would have' : 'has'} ${title} to itself from ${formatRange(clash)} under clause ${b.clauseId}. It opens up on ${formatDate(day)}.` };
}

function avails(ui, store) {
  const f = ui.form;
  const a = ui.asked && answer(ui.asked, store);
  const groups = groupsOf(store.seed.assets);
  return html`<section aria-labelledby="h-avails">
    <h2 id="h-avails">Is it free to license?</h2>
    <form class="form avails" data-submit="avails" novalidate>
      <div class="wide-field"><label for="a-asset">Content</label><select id="a-asset" name="assetId">${groups.map((g) => html`<optgroup label="${g.title}">${g.items.map((x) => html`<option value="${x.id}" ${x.id === f.assetId ? html`selected` : ''}>${x.title}</option>`)}</optgroup>`)}</select></div>
      <div><label for="a-media">Media</label><select id="a-media" name="media">${options(MEDIA_CODES, mediaLabel, f.media)}</select></div>
      <div><label for="a-territory">Territory</label><select id="a-territory" name="territory">${options(TERRITORY_CODES, territoryLabel, f.territory)}</select></div>
      <div><label for="a-start">First day</label><input type="date" id="a-start" name="start" value="${f.start}" ${a?.status === 'error' ? html`aria-invalid="true" aria-describedby="answer"` : ''}></div>
      <div><label for="a-end">Last day</label><input type="date" id="a-end" name="end" value="${f.end}" ${a?.status === 'error' ? html`aria-invalid="true" aria-describedby="answer"` : ''}></div>
      <button class="btn btn-quiet" id="a-check">Check</button>
    </form>
    <p class="answer" id="answer">${a ? html`<span class="glyph" aria-hidden="true">${{ available: '✓', licensed_non_exclusive: '✓', blocked: '✕', error: '!' }[a.status]}</span>${a.text}` : ''}</p>
  </section>`;
}

export function rights(store, { rights: ui }) {
  const groups = groupsOf(store.seed.assets);
  const n = store.open().filter((c) => c.rule === 'EXCLUSIVITY_OVERLAP').length;
  return html`<article class="screen">
    <header class="screen-head"><h1 id="page-title" tabindex="-1">Who can show what, and when</h1>
      <p class="lede">${n ? `${plural(n, 'overlap')} left. Those dates are promised twice.` : 'No dates are promised twice.'}</p></header>
    <div class="form filters" role="group" aria-label="Filter the grid">
      <div><label for="f-territory">Territory</label><select id="f-territory" name="territory" data-change="rights">${options(TERRITORY_CODES, territoryLabel, ui.territory, 'All territories')}</select></div>
      <div><label for="f-media">Media</label><select id="f-media" name="media" data-change="rights">${options(MEDIA_CODES, mediaLabel, ui.media, 'All media')}</select></div>
      <ul class="legend" aria-label="Key"><li><i class="k-ex"></i>Exclusive</li><li><i class="k-non"></i>Not exclusive</li><li><i class="k-draft"></i>Draft</li><li><i class="k-clash"></i>Conflict</li></ul>
    </div>
    <div class="calendar">${grid(groups, ui, store)}${list(groups, ui, store)}</div>
    <p class="note g-foot">Sponsor limits are not grants, so they sit in <a href="#/partnerships">Brand partnerships</a>.</p>
    ${avails(ui, store)}
  </article>`;
}
