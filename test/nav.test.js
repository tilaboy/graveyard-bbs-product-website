import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const navSource = readFileSync(resolve(root, 'js', 'nav.js'), 'utf8');

const FIXTURE = `<!doctype html><html><body>
  <a class="skip" href="#main">Skip</a>
  <header>
    <nav aria-label="Sections">
      <ul>
        <li><a href="#hero">Home</a></li>
        <li><a href="#problem">Problem</a></li>
        <li><a href="#missing">Missing</a></li>
      </ul>
    </nav>
  </header>
  <main id="main" tabindex="-1">
    <section id="hero"><h1 id="hero-title" tabindex="-1">Graveyard BBS</h1></section>
    <section id="problem"><h2 id="problem-title" tabindex="-1">Problem</h2><p>Body</p></section>
  </main>
</body></html>`;

/**
 * Build a fixture window, run js/nav.js in it as a classic script, and stub the
 * browser APIs jsdom lacks (scrollIntoView, matchMedia).
 */
function setup({ reduced = false } = {}) {
  const dom = new JSDOM(FIXTURE, {
    runScripts: 'outside-only',
    url: 'https://example.test/',
    pretendToBeVisual: true
  });
  const win = dom.window;
  const calls = [];
  win.HTMLElement.prototype.scrollIntoView = function (options) {
    calls.push({ id: this.id, options });
  };
  win.matchMedia = (query) => ({
    matches: reduced && query === '(prefers-reduced-motion: reduce)',
    media: query
  });
  win.eval(navSource);
  return { win, doc: win.document, calls };
}

function click(el, init = {}) {
  const win = el.ownerDocument.defaultView;
  const event = new win.MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    button: 0,
    ...init
  });
  el.dispatchEvent(event);
  return event;
}

describe('js/nav.js', () => {
  let ctx;

  beforeEach(() => {
    ctx = setup();
  });

  it('exposes the init hook on window.GraveyardNav', () => {
    expect(typeof ctx.win.GraveyardNav.init).toBe('function');
  });

  it('prevents default and scrolls the target section smoothly', () => {
    const link = ctx.doc.querySelector('nav a[href="#problem"]');
    const event = click(link);
    expect(event.defaultPrevented).toBe(true);
    expect(ctx.calls).toEqual([
      { id: 'problem', options: { behavior: 'smooth', block: 'start' } }
    ]);
  });

  it('uses instant scrolling when reduced motion is preferred', () => {
    const reduced = setup({ reduced: true });
    click(reduced.doc.querySelector('nav a[href="#problem"]'));
    expect(reduced.calls[0].options.behavior).toBe('auto');
  });

  it('moves focus to the section h2', () => {
    click(ctx.doc.querySelector('nav a[href="#problem"]'));
    expect(ctx.doc.activeElement.id).toBe('problem-title');
  });

  it('moves focus to the hero h1 for the hero section', () => {
    ctx.doc.querySelector('nav a[href="#problem"]').focus();
    click(ctx.doc.querySelector('nav a[href="#hero"]'));
    expect(ctx.doc.activeElement.id).toBe('hero-title');
  });

  it('updates the hash through history.pushState', () => {
    click(ctx.doc.querySelector('nav a[href="#problem"]'));
    expect(ctx.win.location.hash).toBe('#problem');
  });

  it('does nothing when the target section is missing', () => {
    const link = ctx.doc.querySelector('nav a[href="#missing"]');
    const event = click(link);
    expect(event.defaultPrevented).toBe(false);
    expect(ctx.calls).toEqual([]);
    expect(ctx.win.location.hash).toBe('');
  });

  it('ignores links outside the nav, such as the skip link', () => {
    const event = click(ctx.doc.querySelector('a.skip'));
    expect(event.defaultPrevented).toBe(false);
    expect(ctx.calls).toEqual([]);
  });

  it('ignores clicks that are not plain left clicks', () => {
    const link = ctx.doc.querySelector('nav a[href="#problem"]');
    const event = click(link, { ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(ctx.calls).toEqual([]);
  });
});
