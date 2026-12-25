import { APP_NAME, SURE } from './config.js';
import { html } from './html.js';
import { formatDate } from './engine/dates.js';
import { createStore } from './state.js';
import { createUi } from './ui.js';
import { overview } from './views/overview.js';
import { intake } from './views/intake.js';
import { rights } from './views/rights.js';
import { precedents } from './views/precedents.js';
import { about } from './views/about.js';
import { STEPS, tourBar } from './tour.js';
import { partnerships, finance, production, activity } from './views/after.js';
import { dealRoom, dealMemo, signDialog } from './views/deal-room.js';

const $ = (sel, root = document) => root.querySelector(sel);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Screens appear in the menu in this order.
const SCREENS = [
  { path: 'overview', title: 'Overview', view: overview },
  { path: 'intake', title: 'Deal intake', view: intake },
  { path: 'deal-room', title: 'Deal room', view: dealRoom },
  { path: 'deal-room/memo', title: 'Deal memo', view: dealMemo, parent: 'deal-room' },
  { path: 'rights', title: 'Rights grid', view: rights },
  { path: 'precedents', title: 'Precedents', view: precedents },
  { path: 'partnerships', title: 'Brand partnerships', view: partnerships },
  { path: 'finance', title: 'Finance', view: finance },
  { path: 'production', title: 'Production', view: production },
  { path: 'activity', title: 'Activity', view: activity },
  { path: 'about', title: 'About', view: about },
];

let store;
let ui;
let arriving = false; // True while a tour step is opening its screen.
const current = () => SCREENS.find((s) => s.path === location.hash.replace(/^#\/?/, '')) ?? SCREENS[0];

function nav(active) {
  return html`<ul>${SCREENS.filter((s) => !s.parent).map((s) => html`<li><a href="#/${s.path}" ${[active.path, active.parent].includes(s.path) ? html`aria-current="page"` : ''}>${s.title}</a></li>`)}</ul>`;
}

const bars = () => new Map([...document.querySelectorAll('[data-bar]')].map((el) => [el.dataset.bar, { left: el.style.left, width: el.style.width }]));

/** The one moment of motion. When a fix is agreed, bars slide from where they were to where they are. */
function slide(before) {
  if (calm.matches) return;
  for (const [key, now] of bars()) {
    const was = before.get(key);
    if (!was || (was.left === now.left && was.width === now.width)) continue;
    $(`[data-bar="${key}"]`).animate([was, now], { duration: 900, easing: 'cubic-bezier(.6,0,.2,1)' });
  }
}

/** The tour sits above the page, so it never covers or blocks anything. */
function drawTour() {
  const bar = $('#tour');
  const on = ui.tour !== null;
  document.documentElement.classList.toggle('has-tour', on);
  bar.hidden = !on;
  if (!on) { bar.innerHTML = ''; return; }
  const here = STEPS[ui.tour].path === current().path;
  bar.innerHTML = tourBar(ui.tour, store, here);
  document.documentElement.style.setProperty('--tour', `${bar.offsetHeight}px`);
  if (here) $(STEPS[ui.tour].target)?.classList.add('tour-target');
}

function showStep() {
  arriving = false;
  $('#tour-title').focus({ preventScroll: true });
  if (STEPS[ui.tour].target === '.band') window.scrollTo(0, 0);
  else $(STEPS[ui.tour].target).scrollIntoView({ block: 'start', behavior: 'auto' });
}

function goToStep(i) {
  if (menu.open) menu.close();
  ui.tour = i;
  if (current().path === STEPS[i].path) { render(); showStep(); return; }
  arriving = true;
  location.hash = `#/${STEPS[i].path}`;
}

function render({ moved = false } = {}) {
  const screen = current();
  const main = $('#main');
  const before = bars();
  const focusId = document.activeElement?.id;
  const opened = [...main.querySelectorAll('details[open][data-keep]')].map((d) => d.dataset.keep);
  const scrolled = [...main.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollLeft]);
  main.innerHTML = screen.view(store, ui);
  document.querySelectorAll('[data-nav]').forEach((el) => { el.innerHTML = nav(screen); });
  document.title = `${screen.title}, ${APP_NAME}`;
  drawTour();
  if (moved && arriving) { showStep(); return; }
  if (moved) {
    window.scrollTo(0, 0);
    $('#page-title')?.focus({ preventScroll: true });
    return;
  }
  scrolled.forEach(([k, x]) => { const el = $(`[data-scroll="${k}"]`); if (el) el.scrollLeft = x; });
  opened.forEach((k) => { const d = $(`[data-keep="${k}"]`); if (d) d.open = true; });
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  slide(before);
}

const say = (text) => { $('#live').textContent = text; };
const dialog = $('#dialog');
const menu = $('#menu');

function jump(id) {
  const heading = document.getElementById(`h-${id}`);
  heading.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  heading.focus({ preventScroll: true });
}
const focusFix = (id) => document.getElementById(`fix-${id}`)?.focus({ preventScroll: true });
const caseOf = (amendId) => store.cases().find((c) => c.options.some((o) => o.id === amendId)).id;

// Moves focus to the first of these that exists, for when the pressed button is gone.
const focusFirst = (...ids) => ids.map((id) => document.getElementById(id)).find(Boolean)?.focus();
const reading = () => store.reading(ui.intake.dealId);
const nextField = () => {
  const i = reading().fields.findIndex((f) => !f.confirmed);
  if (i < 0) focusFirst('save-reading');
  else focusFirst(`confirm-${i}`);
};
const reveal = (id) => document.getElementById(id)?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });

const ACTIONS = {
  'pick-contract': (id) => { ui.intake = { ...createUi(store.seed).intake, dealId: id }; render(); },
  'pick-field': (id) => {
    const clauseId = reading().fields[id].clauseId;
    Object.assign(ui.intake, { field: Number(id), clauseId });
    render();
    if (matchMedia('(min-width: 821px)').matches) reveal(`clause-${clauseId}`);
  },
  'pick-clause': (id) => {
    Object.assign(ui.intake, { field: null, clauseId: id });
    render();
    const i = reading().fields.findIndex((f) => f.clauseId === id);
    if (matchMedia('(min-width: 821px)').matches) reveal(`field-${i}`);
  },
  'confirm-field': (id) => { store.confirmFields(ui.intake.dealId, [Number(id)]); nextField(); },
  'confirm-sure': () => {
    store.confirmFields(ui.intake.dealId, reading().fields.flatMap((f, i) => (!f.confirmed && f.confidence >= SURE ? [i] : [])));
    nextField();
  },
  'toggle-group': (id) => {
    const { open } = ui.rights;
    ui.rights.open = open.includes(id) ? open.filter((x) => x !== id) : [...open, id];
    render();
  },
  'edit-field': (id) => { ui.intake.editing = Number(id); render(); $(`#edit-${id}`).select(); },
  'cancel-edit': (id) => { ui.intake.editing = null; render(); focusFirst(`edit-btn-${id}`); },
  'save-reading': () => {
    if (reading().fields.some((f) => !f.confirmed)) { say('Confirm every field first. Moving to the next one.'); nextField(); return; }
    store.saveReading(ui.intake.dealId);
    focusFirst('save-status');
  },
  request: (id) => { const c = caseOf(id); store.request(id); focusFix(c); },
  withdraw: (id) => { const c = caseOf(id); store.withdraw(id); focusFix(c); },
  agree: (id) => { const c = caseOf(id); store.agree(id); focusFix(c); },
  jump,
  tour: (id) => goToStep(Number(id)),
  'tour-end': () => { ui.tour = null; render(); window.scrollTo(0, 0); $('#page-title').focus({ preventScroll: true }); },
  sign: () => {
    if (!store.canSign()) {
      const next = store.cases().find((c) => c.status !== 'agreed');
      say('Signing is off while conflicts are open. Moving to the next one.');
      jump(next.id);
      return;
    }
    dialog.innerHTML = signDialog(store);
    dialog.showModal();
  },
  'confirm-sign': () => {
    dialog.close();
    store.sign();
    window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    $('#page-title').focus({ preventScroll: true });
  },
  'close-dialog': () => dialog.close(),
  print: () => window.print(),
  skip: () => $('#main').focus(),
  menu: () => menu.showModal(),
  'close-menu': () => menu.close(),
  reset: () => {
    if (menu.open) menu.close();
    ui = createUi(store.seed);
    store.reset();
    if (current() === SCREENS[0]) render({ moved: true });
    else location.hash = `#/${SCREENS[0].path}`;
    say('The demo has started over.');
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && !store) return; // The sample data is still on its way.
  if (el) {
    if (el.dataset.action === 'skip') e.preventDefault();
    ACTIONS[el.dataset.action](el.dataset.id);
  } else if (menu.open && e.target.closest('#menu a')) menu.close();
});
const CHANGES = {
  rights: (el) => { ui.rights[el.name] = el.value; },
  precedents: (el) => { ui.precedents[el.name] = el.value; },
};
document.addEventListener('change', (e) => {
  const run = CHANGES[e.target.dataset.change];
  if (run) { run(e.target); render(); say(`${$('#page-title').nextElementSibling.textContent}`); }
  // Keep a half-filled avails form when the grid above it redraws.
  if (e.target.form?.dataset.submit === 'avails') ui.rights.form[e.target.name] = e.target.value;
});

const SUBMITS = {
  avails: (form) => {
    ui.rights.form = Object.fromEntries(new FormData(form));
    ui.rights.asked = { ...ui.rights.form };
    render();
    say($('#answer').textContent);
  },
  'save-field': (form) => {
    const value = form.elements.value.value.trim();
    if (!value) return;
    ui.intake.editing = null;
    store.confirmFields(ui.intake.dealId, [Number(form.dataset.id)], value);
    nextField();
  },
};
document.addEventListener('submit', (e) => {
  const run = SUBMITS[e.target.dataset.submit];
  if (run) { e.preventDefault(); run(e.target); }
});

// Keep Tab inside an open dialog. The browser returns focus to the opener on close.
document.addEventListener('keydown', (e) => {
  const box = e.key === 'Tab' && $('dialog[open]');
  if (!box) return;
  const stops = [...box.querySelectorAll('a[href], button')];
  const edge = e.shiftKey ? stops[0] : stops.at(-1);
  if (document.activeElement === edge || !box.contains(document.activeElement)) {
    e.preventDefault();
    (e.shiftKey ? stops.at(-1) : stops[0]).focus();
  }
});
window.addEventListener('hashchange', () => { if (store) render({ moved: true }); });

async function start() {
  sessionStorage.removeItem('retried');
  document.querySelectorAll('[data-app-name]').forEach((el) => { el.textContent = APP_NAME; });
  const res = await fetch(new URL('../data/seed.json', import.meta.url));
  if (!res.ok) throw new Error(`Sample data returned ${res.status}`);
  store = createStore(await res.json());
  ui = createUi(store.seed);
  const { studio, today } = store.seed.meta;
  $('#studio').innerHTML = html`${studio}<br>${formatDate(today)}`;
  store.subscribe((entry) => { if (entry) { render(); say(entry.text); } });
  render();
}
start().catch((err) => {
  console.error(err);
  $('#main').innerHTML = html`<div class="load-error"><h1>The sample data did not load</h1><p>Check your connection and reload the page. If you opened the file directly, run it from a local web server as the README explains.</p></div>`;
});
