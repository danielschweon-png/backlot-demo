// Checks that the repository is safe to publish. Do not edit to make a build pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', 'node_modules', '.claude', 'test-results']);
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  if (SKIP.has(n) || n === '.DS_Store') return [];
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(root);
const rel = (p) => relative(root, p).replaceAll('\\', '/');
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.md', '.svg', '.yml', '.txt']);
const text = files.filter((f) => TEXT.has(extname(f)));
const shipped = text.filter((f) => /^(index\.html|src\/|styles\/|README\.md)/.test(rel(f)));

test('the files a visitor needs are here', () => {
  for (const f of ['index.html', 'README.md', 'LICENSE', 'src/engine/index.js', 'data/seed.json']) assert.ok(existsSync(join(root, f)), f);
});

test('no private documents, keys or large files', () => {
  for (const f of files) {
    assert.ok(!['.pptx', '.ppt', '.docx', '.xlsx', '.pdf', '.env', '.key', '.pem'].includes(extname(f)) && !rel(f).startsWith('.env'), rel(f));
    assert.ok(statSync(f).size < 2_000_000, `${rel(f)} is over 2 MB`);
  }
  for (const f of text) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}/, rel(f));
    assert.doesNotMatch(s, /[\w.+-]+@(gmail|london|columbia|gsb)\b/i, `${rel(f)} has an email address`);
  }
});

test('no real platforms, streamers or brands in the product', () => {
  const real = /\b(YouTube|Netflix|Hulu|Disney|Spotify|TikTok|Instagram|Roku|Tubi|Pluto TV|Red Bull|MrBeast|Beast Industries|Dhar Mann|Spotter|Rightsline)\b/i;
  for (const f of [...shipped, join(root, 'data/seed.json')]) assert.doesNotMatch(readFileSync(f, 'utf8'), real, rel(f));
});

test('the page makes no outside requests and has no eval', () => {
  for (const f of shipped.filter((x) => extname(x) !== '.md')) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /<(script|link|img|iframe)[^>]+(src|href)=["'](https?:)?\/\//i, rel(f));
    assert.doesNotMatch(s, /@import\s+(url\()?["']?https?:|url\(["']?https?:|fetch\(\s*["'`]https?:|\beval\(|new Function\(/, rel(f));
  }
});

test('the page says it is a demo', () => {
  const s = shipped.map((f) => readFileSync(f, 'utf8')).join('\n');
  assert.match(s, /invented/i);
  assert.match(s, /not legal advice/i);
  assert.match(s, /simulated/i);
});

test('visitor-facing copy has no em dashes', () => {
  for (const f of shipped) assert.ok(!readFileSync(f, 'utf8').includes('\u2014'), rel(f));
});
