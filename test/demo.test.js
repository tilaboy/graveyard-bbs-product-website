import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const demoSource = readFileSync(resolve(root, 'js', 'demo.js'), 'utf8');
const demoJsonText = readFileSync(resolve(root, 'data', 'demo.json'), 'utf8');
const indexHtml = readFileSync(resolve(root, 'index.html'), 'utf8');
const demoData = JSON.parse(demoJsonText);

/** A tiny fake clock: setTimeout queues work, advance(ms) runs what is due. */
function fakeTimers() {
  let now = 0;
  let nextId = 1;
  let queue = [];
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      queue.push({ id, fn, at: now + (ms || 0) });
      return id;
    },
    clearTimeout(id) {
      queue = queue.filter((t) => t.id !== id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        queue.sort((a, b) => a.at - b.at || a.id - b.id);
        const next = queue[0];
        if (!next || next.at > end) break;
        queue.shift();
        now = next.at;
        next.fn();
      }
      now = end;
    }
  };
}

const flush = () => new Promise((resolveFlush) => setImmediate(resolveFlush));

/**
 * Build the real index.html in jsdom, stub the browser APIs jsdom lacks, and run
 * js/demo.js as a classic script in that window.
 */
function setup({ reduced = false, fetchImpl, observer = true } = {}) {
  const dom = new JSDOM(indexHtml, {
    runScripts: 'outside-only',
    url: 'https://example.test/',
    pretendToBeVisual: true
  });
  const win = dom.window;
  const timers = fakeTimers();
  const observed = [];
  const warnings = [];

  win.matchMedia = (query) => ({
    matches: reduced && query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {}
  });
  win.setTimeout = timers.setTimeout;
  win.clearTimeout = timers.clearTimeout;
  win.console = { ...win.console, warn: (...args) => warnings.push(args) };
  win.fetch = fetchImpl || (() => Promise.reject(new Error('no network')));
  if (observer) {
    win.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
        this.disconnected = false;
        observed.push(this);
      }
      observe() {}
      disconnect() {
        this.disconnected = true;
      }
    };
  }

  win.eval(demoSource);

  const doc = win.document;
  return {
    doc,
    timers,
    observed,
    warnings,
    el: {
      caption: doc.getElementById('demo-caption'),
      terminal: doc.getElementById('demo-terminal'),
      frame: doc.querySelector('#demo-terminal .terminal-frame'),
      play: doc.getElementById('demo-play'),
      still: doc.getElementById('demo-still')
    }
  };
}

/** A fetch stub that serves demo.json and records its calls. */
function serveDemo(calls = []) {
  return (url) => {
    calls.push(url);
    return Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse(demoJsonText) });
  };
}

describe('data/demo.json (R5.1, R5.2, R5.4)', () => {
  it('has a caption, a boolean real flag and at least three text steps', () => {
    expect(typeof demoData.caption).toBe('string');
    expect(demoData.caption.trim()).not.toBe('');
    expect(typeof demoData.real).toBe('boolean');
    expect(demoData.steps.length).toBeGreaterThanOrEqual(3);
    demoData.steps.forEach((step) => expect(typeof step).toBe('string'));
  });

  it('keeps every frame in order and within 30 s (R5.1)', () => {
    let last = 0;
    demoData.frames.forEach((frame) => {
      expect(frame.at).toBeGreaterThanOrEqual(last);
      expect(frame.at).toBeLessThanOrEqual(30000);
      expect(typeof frame.text).toBe('string');
      last = frame.at;
    });
    expect(demoData.frames.length).toBeGreaterThan(0);
  });

  it('caption says the replay is scripted or real (R5.2)', () => {
    expect(demoData.caption).toMatch(demoData.real ? /real|recorded/ : /Scripted/);
  });
});

describe('still image and steps (R5.3, R5.4)', () => {
  it('ships a still SVG that the demo section points at', () => {
    expect(existsSync(resolve(root, 'assets', 'demo-still.svg'))).toBe(true);
    expect(indexHtml).toMatch(/id="demo-still" src="assets\/demo-still.svg"/);
  });

  it('does not touch the steps list while running', async () => {
    const ctx = setup({ fetchImpl: serveDemo() });
    const before = ctx.doc.getElementById('demo-steps').innerHTML;
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    ctx.timers.advance(2000);
    expect(ctx.doc.getElementById('demo-steps').innerHTML).toBe(before);
  });
});

describe('reduced motion (R5.3, R9.6)', () => {
  it('shows the still and a Play demo button, with no autoplay', async () => {
    const ctx = setup({ reduced: true, fetchImpl: serveDemo() });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(ctx.el.still.hidden).toBe(false);
    expect(ctx.el.terminal.hidden).toBe(true);
    expect(ctx.el.play.hidden).toBe(false);
    expect(ctx.el.play.textContent).toBe('Play demo');
    ctx.timers.advance(60000);
    expect(ctx.el.frame.textContent).toBe('');
    expect(ctx.el.still.hidden).toBe(false);
  });

  it('plays the replay only after the Play button is pressed', async () => {
    const ctx = setup({ reduced: true, fetchImpl: serveDemo() });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    ctx.el.play.click();
    expect(ctx.el.still.hidden).toBe(true);
    expect(ctx.el.terminal.hidden).toBe(false);
    ctx.timers.advance(1000);
    expect(ctx.el.frame.textContent).toContain('ATDT graveyard');
    expect(ctx.el.frame.textContent.endsWith('_')).toBe(false);
  });
});

describe('lazy load (R11.4)', () => {
  it('does not fetch demo.json until the section nears the viewport', async () => {
    const calls = [];
    const ctx = setup({ fetchImpl: serveDemo(calls) });
    await flush();
    expect(calls).toHaveLength(0);
    ctx.observed[0].callback([{ isIntersecting: false }]);
    expect(calls).toHaveLength(0);
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(calls).toEqual(['data/demo.json']);
    expect(ctx.observed[0].disconnected).toBe(true);
  });

  it('loads on page load when IntersectionObserver is missing', async () => {
    const calls = [];
    setup({ observer: false, fetchImpl: serveDemo(calls) });
    await flush();
    expect(calls).toEqual(['data/demo.json']);
  });
});

describe('autoplay with normal motion', () => {
  it('starts the replay once visible and shows the caption', async () => {
    const ctx = setup({ fetchImpl: serveDemo() });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(ctx.el.caption.textContent).toBe(demoData.caption);
    expect(ctx.el.terminal.hidden).toBe(false);
    ctx.timers.advance(900);
    expect(ctx.el.frame.textContent).toContain('CONNECT 14400');
  });

  it('blinks the cursor at most once a second', async () => {
    const ctx = setup({ fetchImpl: serveDemo() });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    // Frames end at 24 s and the loop restarts at 27 s: sample only the quiet window.
    ctx.timers.advance(24000);
    let changes = 0;
    let last = ctx.el.frame.textContent;
    for (let t = 0; t < 3000; t += 100) {
      ctx.timers.advance(100);
      if (ctx.el.frame.textContent !== last) {
        changes += 1;
        last = ctx.el.frame.textContent;
      }
    }
    expect(changes).toBeGreaterThan(0);
    expect(changes).toBeLessThanOrEqual(3);
  });

  it('plays no sound', () => {
    expect(demoSource).not.toMatch(/Audio|speechSynthesis|\.play\(\)/);
  });
});

describe('failure keeps the still image and steps (R5.5)', () => {
  it('keeps the still, hides the terminal and warns when fetch rejects', async () => {
    const ctx = setup({ fetchImpl: () => Promise.reject(new Error('offline')) });
    const stepsBefore = ctx.doc.getElementById('demo-steps').innerHTML;
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(ctx.el.still.hidden).toBe(false);
    expect(ctx.el.terminal.hidden).toBe(true);
    expect(ctx.el.play.hidden).toBe(true);
    expect(ctx.el.terminal.getAttribute('data-state')).toBe('fallback');
    expect(ctx.doc.getElementById('demo-steps').innerHTML).toBe(stepsBefore);
    expect(ctx.warnings.length).toBe(1);
  });

  it('treats a non-2xx response as a failure', async () => {
    const ctx = setup({
      fetchImpl: () => Promise.resolve({ ok: false, status: 404, json: async () => ({}) })
    });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(ctx.el.still.hidden).toBe(false);
    expect(ctx.el.terminal.hidden).toBe(true);
  });

  it('treats invalid demo data as a failure', async () => {
    const ctx = setup({
      fetchImpl: () => Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ caption: 'x', real: false, steps: [], frames: [] })
      })
    });
    ctx.observed[0].callback([{ isIntersecting: true }]);
    await flush();
    expect(ctx.el.still.hidden).toBe(false);
    expect(ctx.el.terminal.hidden).toBe(true);
    expect(ctx.el.terminal.getAttribute('data-state')).toBe('fallback');
  });
});
