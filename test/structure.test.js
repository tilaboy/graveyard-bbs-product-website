import { describe, it, expect } from 'vitest';
import { loadPage } from './helpers/page.js';

const SECTIONS = ['hero', 'problem', 'mapping', 'demo', 'hackathon', 'related', 'start'];
const MARKERS = ['mapping', 'related', 'commands', 'demo-steps'];
const LICENSE_URL = 'https://github.com/tilaboy/Graveyard-BBS/blob/main/LICENSE';
const REPO_URL = 'https://github.com/tilaboy/Graveyard-BBS';

describe('page structure (R1, R6.4, R10.2, R10.3, R11.5, R12.2)', () => {
  const doc = loadPage();

  it('has the seven sections in order with their ids (R1.1)', () => {
    const ids = [...doc.querySelectorAll('main > section')].map((s) => s.id);
    expect(ids).toEqual(SECTIONS);
  });

  it('gives each section a heading with id <section>-title and tabindex -1 (R1.1, R1.3)', () => {
    for (const id of SECTIONS) {
      const heading = doc.getElementById(`${id}-title`);
      expect(heading, `${id}-title`).not.toBeNull();
      expect(heading.tagName).toBe(id === 'hero' ? 'H1' : 'H2');
      expect(heading.getAttribute('tabindex')).toBe('-1');
      expect(heading.closest('section').id).toBe(id);
    }
  });

  it('has exactly one h1, in the hero (R10.3)', () => {
    const h1s = doc.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0].closest('section').id).toBe('hero');
  });

  it('has a skip link to #main as the first focusable element (R10.2)', () => {
    const skip = doc.querySelector('a.skip');
    expect(skip).not.toBeNull();
    expect(skip.getAttribute('href')).toBe('#main');
    const focusable = doc.querySelector(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    expect(focusable).toBe(skip);
  });

  it('has landmark elements header, nav, main and footer (R10.3)', () => {
    expect(doc.querySelector('header')).not.toBeNull();
    expect(doc.querySelector('header nav')).not.toBeNull();
    expect(doc.querySelector('main#main')).not.toBeNull();
    expect(doc.querySelector('footer')).not.toBeNull();
  });

  it('has one nav link per section, including #hackathon (R1.2, R6.4)', () => {
    const hrefs = [...doc.querySelectorAll('header nav a')].map((a) => a.getAttribute('href'));
    for (const id of SECTIONS) {
      expect(hrefs).toContain(`#${id}`);
    }
    expect(hrefs).toContain('#hackathon');
  });

  it('shows the MIT licence link and repo link, and NO CARRIER, in the footer (R1.4)', () => {
    const footer = doc.querySelector('footer');
    const licence = footer.querySelector(`a[href="${LICENSE_URL}"]`);
    expect(licence).not.toBeNull();
    expect(licence.textContent).toMatch(/MIT/);
    expect(footer.querySelector(`a[href="${REPO_URL}"]`)).not.toBeNull();
    expect(footer.textContent).toContain('NO CARRIER');
  });

  it('has the head tags: title, description, Open Graph, CSP, stylesheets, favicon (R11.5)', () => {
    expect(doc.querySelector('title').textContent.trim()).not.toBe('');
    expect(doc.querySelector('meta[name="description"]').getAttribute('content')).not.toBe('');
    for (const prop of ['og:title', 'og:description', 'og:type', 'og:image']) {
      expect(doc.querySelector(`meta[property="${prop}"]`), prop).not.toBeNull();
    }
    expect(doc.querySelector('meta[property="og:image"]').getAttribute('content')).toBe(
      'assets/og.svg'
    );
    const csp = doc.querySelector('meta[http-equiv="Content-Security-Policy"]');
    expect(csp.getAttribute('content')).toContain("default-src 'self'");
    expect(doc.querySelector('link[rel="stylesheet"][href="css/theme.css"]')).not.toBeNull();
    expect(doc.querySelector('link[rel="stylesheet"][href="css/site.css"]')).not.toBeNull();
    expect(doc.querySelector('link[rel="icon"][href="assets/favicon.svg"]')).not.toBeNull();
  });

  it('has the demo and related containers from design.md (R5, R4, R7)', () => {
    expect(doc.querySelector('[data-region="mapping"]')).not.toBeNull();
    expect(doc.querySelector('[data-region="related"]')).not.toBeNull();
    expect(doc.querySelector('#demo #demo-terminal')).not.toBeNull();
    expect(doc.querySelector('#demo #demo-play')).not.toBeNull();
    expect(doc.querySelector('#demo img#demo-still')).not.toBeNull();
    expect(doc.querySelector('#demo ol#demo-steps')).not.toBeNull();
  });

  it('has the four build marker pairs, each closed once and not nested (design.md)', () => {
    const html = doc.documentElement.innerHTML;
    for (const name of MARKERS) {
      const open = `<!-- build:${name} -->`;
      const close = `<!-- /build:${name} -->`;
      expect(html.split(open).length - 1, open).toBe(1);
      expect(html.split(close).length - 1, close).toBe(1);
      expect(html.indexOf(open)).toBeLessThan(html.indexOf(close));
    }
  });

  it('loads the four classic defer scripts, in order, with no module type (R11.1)', () => {
    const scripts = [...doc.querySelectorAll('script[src]')];
    expect(scripts.map((s) => s.getAttribute('src'))).toEqual([
      'js/nav.js',
      'js/tables.js',
      'js/copy.js',
      'js/demo.js',
    ]);
    for (const s of scripts) {
      expect(s.hasAttribute('defer')).toBe(true);
      expect(s.getAttribute('type')).toBeNull();
    }
  });
});
