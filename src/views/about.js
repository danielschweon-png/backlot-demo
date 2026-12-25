import { html } from '../html.js';
import { APP_NAME } from '../config.js';

/** On GitHub Pages the address gives the repository away, so it is never typed in here. */
function repository() {
  const host = globalThis.location?.hostname ?? '';
  const [repo] = (globalThis.location?.pathname ?? '').split('/').filter(Boolean);
  return host.endsWith('.github.io') && repo ? `https://github.com/${host.split('.')[0]}/${repo}` : null;
}

export function about(store) {
  const { seed } = store;
  const repo = repository();
  return html`<article class="screen about">
    <header class="screen-head"><h1 id="page-title" tabindex="-1">About this demo</h1>
      <p class="lede">${APP_NAME} is business affairs software for creator studios. It reads a new deal against every deal already signed and shows what collides before anyone signs.</p></header>
    <section><h2>What is real</h2>
      <p>The conflict check is real. It runs in your browser on the sample data each time a fix is agreed. It is a set of plain rules, not AI.</p>
      <ul class="bullets"><li>Nobody else may show content that one deal keeps exclusive, on a shared day in a shared territory.</li><li>A sponsor one deal bars may not be promised by another on the same content and days.</li><li>A planned post must fall inside the dates of the rights it relies on.</li></ul>
      <p>The rights calendar, avails answers, planned post checks, benchmarks, deadlines and collaborator statement are worked out the same way.</p></section>
    <section><h2>What is simulated</h2>
      <ul class="bullets"><li>Contract reading. The fields and confidence scores were written ahead of time.</li><li>Replies and signatures. Nothing is sent to anyone.</li><li>The data. Every company, person, contract and number is invented, including the ${seed.comparables.length} deals behind the benchmarks.</li></ul>
      <p>The demo keeps everything in memory. Reloading the page starts it over.</p></section>
    <section><h2>Where it came from</h2>
      <p>It began as a pitch by a team of six at Columbia Business School. ${APP_NAME} is a working name. This is a class project, not a product on sale, and nothing here is legal advice.</p></section>
    <section><h2>Look inside</h2>
      <p>${repo ? html`<a href="${repo}">See the source on GitHub</a>, or go straight to` : 'Read'} <a href="src/engine/conflicts.js">the conflict rules</a> and <a href="data/seed.json">the sample data</a>.</p></section>
  </article>`;
}
