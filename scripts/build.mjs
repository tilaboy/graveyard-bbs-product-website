#!/usr/bin/env node
// Fills the four build regions of index.html from data/*.json (R4.4, R5.4, R7.6, R8.2, R11.2).
// `node scripts/build.mjs` rewrites index.html. `--check` writes nothing and exits 1 when the
// committed index.html differs from what the data renders to (drift).
// Only text between <!-- build:NAME --> and <!-- /build:NAME --> changes.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Escape text for use in HTML text or a double-quoted attribute. */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replace the body of one marked region. `entries` is a list of strings; each string
 * becomes one line in the region, indented like the opening marker. An entry may contain
 * newlines (a command block), and those lines are not indented, so `<pre>` text stays exact.
 */
function fill(html, name, entries) {
  const pattern = new RegExp(
    `^([ \\t]*)<!-- build:${name} -->[\\s\\S]*?<!-- /build:${name} -->`,
    'm'
  );
  const match = html.match(pattern);
  if (!match) throw new Error(`marker build:${name} not found in index.html`);
  const indent = match[1];
  const body = entries.map((entry) => `${indent}${entry}`).join('\n');
  return html.replace(
    pattern,
    () => `${indent}<!-- build:${name} -->\n${body}\n${indent}<!-- /build:${name} -->`
  );
}

function requireArray(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value;
}

/** mapping region: one plain-text fallback item per Pairs row (R4.4). */
function mappingEntries(mapping) {
  const rows = requireArray(mapping?.rows, 'mapping.rows');
  const items = rows.map(
    (row) =>
      `<li>${escapeHtml(row.concept)}: 1990s BBS: ${escapeHtml(row.bbs)}. ` +
      `Graveyard BBS: ${escapeHtml(row.graveyard)}. ` +
      `What it fixes: ${escapeHtml(row.fixes)}.</li>`
  );
  return [
    '<ul class="fallback" data-fallback>',
    ...items.map((item) => `  ${item}`),
    '</ul>',
  ];
}

/** related region: one plain-text fallback item per Related entry (R7.6). */
function relatedEntries(related) {
  const entries = requireArray(related?.entries, 'related.entries');
  const items = entries.map(
    (entry) =>
      `<li><a href="${escapeHtml(entry.url)}" rel="noopener">${escapeHtml(entry.name)}</a>: ` +
      `${escapeHtml(entry.what)} Difference: ${escapeHtml(entry.difference)}</li>`
  );
  return [
    '<ul class="fallback" data-fallback>',
    ...items.map((item) => `  ${item}`),
    '</ul>',
  ];
}

/** commands region: a heading and one figure.cmd per install block (R8.2). No Copy button. */
function commandEntries(commands) {
  const blocks = requireArray(commands?.blocks, 'commands.blocks');
  return blocks.flatMap((block) => {
    const code = requireArray(block.lines, `block ${block.id} lines`).map(escapeHtml).join('\n');
    return [
      `<h3 id="start-${escapeHtml(block.id)}">${escapeHtml(block.title)}</h3>`,
      `<figure class="cmd"><pre><code>${code}</code></pre></figure>`,
    ];
  });
}

/** demo-steps region: the text steps as list items (R5.4). */
function demoStepEntries(demo) {
  const steps = requireArray(demo?.steps, 'demo.steps');
  return steps.map((step) => `<li>${escapeHtml(step)}</li>`);
}

/**
 * Render index.html with the four regions filled from `data`.
 * @param {string} html   the current index.html text
 * @param {{mapping: object, related: object, commands: object, demo: object}} data
 * @returns {string}
 */
export function render(html, data) {
  let out = html;
  out = fill(out, 'mapping', mappingEntries(data.mapping));
  out = fill(out, 'related', relatedEntries(data.related));
  out = fill(out, 'commands', commandEntries(data.commands));
  out = fill(out, 'demo-steps', demoStepEntries(data.demo));
  return out;
}

/** Read the four data files and index.html from the repo root. */
export function loadInputs(dir = root) {
  const read = (rel) => readFileSync(resolve(dir, rel), 'utf8');
  return {
    html: read('index.html'),
    data: {
      mapping: JSON.parse(read('data/mapping.json')),
      related: JSON.parse(read('data/related.json')),
      commands: JSON.parse(read('data/commands.json')),
      demo: JSON.parse(read('data/demo.json')),
    },
  };
}

function main(argv) {
  const check = argv.includes('--check');
  const { html, data } = loadInputs();
  const rendered = render(html, data);
  const path = resolve(root, 'index.html');

  if (check) {
    if (rendered !== html) {
      console.error('index.html is out of date with data/*.json. Run: npm run build');
      return 1;
    }
    console.log('index.html matches data/*.json');
    return 0;
  }

  writeFileSync(path, rendered);
  console.log(rendered === html ? 'index.html is up to date' : 'index.html rebuilt from data/*.json');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
