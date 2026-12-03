import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { render, loadInputs, escapeHtml } from '../scripts/build.mjs';
import { loadHtml } from './helpers/page.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { html, data } = loadInputs(root);

describe('index.html drift check (design: build markers)', () => {
  it('committed index.html equals render() of the data files', () => {
    expect(render(html, data)).toBe(html);
  });

  it('render() is idempotent', () => {
    const once = render(html, data);
    expect(render(once, data)).toBe(once);
  });

  it('a change in data changes the rendered page', () => {
    const changed = structuredClone(data);
    changed.demo.steps = [...changed.demo.steps, 'An extra step.'];
    expect(render(html, changed)).not.toBe(html);
  });

  it('fails loudly when a build marker is missing', () => {
    const broken = html.replace('<!-- /build:related -->', '');
    expect(() => render(broken, data)).toThrow(/build:related/);
  });
});

describe('build fills the four regions from data (R4.4, R5.4, R7.6, R8.2)', () => {
  const doc = loadHtml(render(html, data));

  it('mapping: one fallback item per row, with concept text (R4.4)', () => {
    const items = doc.querySelectorAll('[data-region="mapping"] [data-fallback] li');
    expect(items.length).toBe(data.mapping.rows.length);
    expect(items[0].textContent).toContain(data.mapping.rows[0].concept);
  });

  it('related: one fallback item per entry, linked (R7.6)', () => {
    const items = doc.querySelectorAll('[data-region="related"] [data-fallback] li');
    expect(items.length).toBe(data.related.entries.length);
    const first = doc.querySelector('[data-region="related"] [data-fallback] a');
    expect(first.getAttribute('href')).toBe(data.related.entries[0].url);
  });

  it('commands: one heading and one figure.cmd per block, with no Copy button (R8.2)', () => {
    const figures = doc.querySelectorAll('#start figure.cmd');
    expect(figures.length).toBe(data.commands.blocks.length);
    figures.forEach((figure, i) => {
      const code = figure.querySelector('pre code').textContent;
      expect(code).toBe(data.commands.blocks[i].lines.join('\n'));
      expect(figure.querySelector('button')).toBeNull();
    });
  });

  it('demo-steps: one list item per step (R5.4)', () => {
    const items = doc.querySelectorAll('#demo-steps li');
    expect(items.length).toBe(data.demo.steps.length);
    expect(items[0].textContent).toBe(data.demo.steps[0]);
  });
});

describe('escaping', () => {
  it('escapes markup characters in data', () => {
    expect(escapeHtml('<b>"A" & \'B\'</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;');
  });

  it('keeps markup-like data as text, not elements', () => {
    const tricky = structuredClone(data);
    tricky.demo.steps = ['<img src=x onerror=alert(1)>'];
    const doc = loadHtml(render(html, tricky));
    expect(doc.querySelector('#demo-steps img')).toBeNull();
    expect(doc.querySelector('#demo-steps li').textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('build script wiring', () => {
  it('npm run build calls scripts/build.mjs', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    expect(pkg.scripts.build).toBe('node scripts/build.mjs');
  });
});
