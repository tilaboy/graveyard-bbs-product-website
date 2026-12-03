import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, extname } from 'node:path';
import { loadPage } from './helpers/page.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KB = 1024;
const MB = 1024 * 1024;
const PAGE_BUDGET = 150 * KB;
const DEMO_BUDGET = 3 * MB;
const EXTERNAL = /^(https?:)?\/\//i;

const doc = loadPage();
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

/** Every element attribute that points at an asset (src, or href on link). */
function assetRefs() {
  const refs = [];
  for (const el of doc.querySelectorAll('[src]')) {
    refs.push({ where: el.tagName.toLowerCase(), value: el.getAttribute('src') });
  }
  for (const el of doc.querySelectorAll('link[href]')) {
    refs.push({ where: `link[rel=${el.getAttribute('rel')}]`, value: el.getAttribute('href') });
  }
  const ogImage = doc.querySelector('meta[property="og:image"]');
  if (ogImage) refs.push({ where: 'meta[og:image]', value: ogImage.getAttribute('content') });
  return refs;
}

/** Local references: anything that is not a fragment, a data: URL, mailto: or an external URL. */
function localRefs() {
  return assetRefs().filter(
    (r) => r.value && !r.value.startsWith('#') && !/^(data|mailto|tel):/i.test(r.value)
  );
}

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else out.push(full);
  }
  return out;
}

function sizeOf(paths) {
  return paths.reduce((sum, p) => sum + statSync(p).size, 0);
}

describe('assets: no external hosts (R9.5)', () => {
  it('has no external host in any src or asset href in index.html', () => {
    const external = assetRefs().filter((r) => EXTERNAL.test(r.value));
    expect(external).toEqual([]);
  });

  it('has no external host in url() references of the CSS files', () => {
    for (const file of ['css/theme.css', 'css/site.css']) {
      const css = readFileSync(resolve(root, file), 'utf8');
      const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]);
      expect(urls.filter((u) => EXTERNAL.test(u)), file).toEqual([]);
    }
  });

  it('has no @import of an external stylesheet', () => {
    for (const file of ['css/theme.css', 'css/site.css']) {
      const css = readFileSync(resolve(root, file), 'utf8');
      expect(css, file).not.toMatch(/@import\s+(url\(\s*)?['"]?(https?:)?\/\//i);
    }
  });
});

describe('assets: every local reference exists (R12.2)', () => {
  it('finds at least the stylesheets, the script tags and the favicon as local references', () => {
    const values = localRefs().map((r) => r.value);
    expect(values).toEqual(
      expect.arrayContaining([
        'css/theme.css',
        'css/site.css',
        'assets/favicon.svg',
        'assets/og.svg',
        'js/nav.js',
        'js/tables.js',
        'js/copy.js',
        'js/demo.js',
      ])
    );
  });

  it('points every local reference in index.html at a file that exists', () => {
    const missing = localRefs()
      .map((r) => r.value.split('#')[0].split('?')[0])
      .filter((p) => p !== '' && !existsSync(resolve(root, p)));
    expect(missing).toEqual([]);
  });
});

describe('assets: size budgets (R11.3, R11.4)', () => {
  it('keeps HTML plus CSS plus JS at most 150 KB before compression (R11.3)', () => {
    const files = [
      resolve(root, 'index.html'),
      ...filesUnder(resolve(root, 'css')),
      ...filesUnder(resolve(root, 'js')),
    ];
    const total = sizeOf(files);
    expect(total, `${total} bytes`).toBeLessThanOrEqual(PAGE_BUDGET);
  });

  it('keeps the demo media at most 3 MB (R11.4)', () => {
    const files = [...filesUnder(resolve(root, 'assets')), resolve(root, 'data', 'demo.json')];
    const total = sizeOf(files);
    expect(total, `${total} bytes`).toBeLessThanOrEqual(DEMO_BUDGET);
  });

  it('has the Open Graph image and favicon as real SVG files', () => {
    for (const file of ['assets/og.svg', 'assets/favicon.svg']) {
      expect(extname(file)).toBe('.svg');
      const text = readFileSync(resolve(root, file), 'utf8');
      expect(text, file).toContain('<svg');
    }
  });
});

describe('assets: static file:// checks (R11.1, R11.5)', () => {
  it('has no type="module" script anywhere in index.html', () => {
    expect(html).not.toMatch(/type\s*=\s*["']module["']/i);
  });

  it('has no root-absolute or http://localhost local reference', () => {
    const bad = localRefs().filter(
      (r) => r.value.startsWith('/') || /^http:\/\/localhost/i.test(r.value)
    );
    expect(bad).toEqual([]);
  });

  it('has every script as a classic defer script', () => {
    const scripts = [...doc.querySelectorAll('script')];
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) {
      const type = s.getAttribute('type');
      expect(type === null || type === 'text/javascript', s.outerHTML).toBe(true);
      if (s.hasAttribute('src')) {
        expect(s.hasAttribute('defer'), s.getAttribute('src')).toBe(true);
      }
    }
  });

  it('has the og:image and favicon links the head promises (R11.5)', () => {
    expect(doc.querySelector('meta[property="og:image"]').getAttribute('content')).toBe(
      'assets/og.svg'
    );
    expect(doc.querySelector('link[rel="icon"]').getAttribute('href')).toBe('assets/favicon.svg');
  });
});
