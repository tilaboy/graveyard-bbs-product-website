import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const copySource = readFileSync(resolve(root, 'js', 'copy.js'), 'utf8');

const FIXTURE = `<!doctype html><html><body>
  <section id="commands">
    <figure class="cmd"><pre><code>npx graveyard-bbs init
git clone https://github.com/tilaboy/Graveyard-BBS</code></pre></figure>
    <figure class="cmd"><pre><code>npm install -g graveyard-bbs</code></pre></figure>
  </section>
  <figure class="other"><pre><code>not a command block</code></pre></figure>
</body></html>`;

const FIRST = 'npx graveyard-bbs init\ngit clone https://github.com/tilaboy/Graveyard-BBS';
const SECOND = 'npm install -g graveyard-bbs';

/**
 * Build a jsdom window with the fixture DOM and load js/copy.js into it.
 * The script runs in the Node realm, so vitest fake timers control its setTimeout.
 * @param {{ clipboard?: unknown }} options
 */
function setup(options = {}) {
  const dom = new JSDOM(FIXTURE, { url: 'https://example.test/' });
  const win = dom.window;
  if (options.clipboard !== undefined) {
    Object.defineProperty(win.navigator, 'clipboard', {
      value: options.clipboard,
      configurable: true
    });
  }
  new Function('window', copySource)(win);
  win.GraveyardCopy.init(win.document, win);
  return { win, doc: win.document };
}

function fakeClipboard(result = Promise.resolve()) {
  return { writeText: vi.fn(() => result) };
}

async function flush() {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}

describe('copy buttons', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds one Copy button to every figure.cmd and none to other figures', () => {
    const { doc } = setup({ clipboard: fakeClipboard() });
    const cmds = doc.querySelectorAll('figure.cmd');
    expect(cmds.length).toBe(2);
    cmds.forEach((figure) => {
      const buttons = figure.querySelectorAll('button');
      expect(buttons.length).toBe(1);
      expect(buttons[0].textContent).toBe('Copy');
      expect(buttons[0].type).toBe('button');
    });
    expect(doc.querySelector('figure.other button')).toBeNull();
  });

  it('is idempotent when init runs twice', () => {
    const { win, doc } = setup({ clipboard: fakeClipboard() });
    win.GraveyardCopy.init(doc, win);
    expect(doc.querySelectorAll('figure.cmd button').length).toBe(2);
    expect(doc.querySelectorAll('[data-region="copy-status"]').length).toBe(1);
  });

  it('creates one polite live status element', () => {
    const { doc } = setup({ clipboard: fakeClipboard() });
    const status = doc.querySelector('[data-region="copy-status"]');
    expect(status).not.toBeNull();
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('');
  });

  it('copies the command text without the trailing newline and shows Copied', async () => {
    const clipboard = fakeClipboard();
    const { doc } = setup({ clipboard });
    const button = doc.querySelector('figure.cmd button');

    button.click();
    await flush();

    expect(clipboard.writeText).toHaveBeenCalledWith(FIRST);
    expect(button.textContent).toBe('Copied');
    expect(doc.querySelector('[data-region="copy-status"]').textContent).toBe('Copied');
  });

  it('reverts to Copy after 2 seconds', async () => {
    const { doc } = setup({ clipboard: fakeClipboard() });
    const button = doc.querySelector('figure.cmd button');
    const status = doc.querySelector('[data-region="copy-status"]');

    button.click();
    await flush();
    vi.advanceTimersByTime(1999);
    expect(button.textContent).toBe('Copied');
    expect(status.textContent).toBe('Copied');

    vi.advanceTimersByTime(1);
    expect(button.textContent).toBe('Copy');
    expect(status.textContent).toBe('');
  });

  it('restarts the 2 second timer when clicked again', async () => {
    const { doc } = setup({ clipboard: fakeClipboard() });
    const button = doc.querySelector('figure.cmd button');

    button.click();
    await flush();
    vi.advanceTimersByTime(1500);
    button.click();
    await flush();
    vi.advanceTimersByTime(1500);
    expect(button.textContent).toBe('Copied');

    vi.advanceTimersByTime(500);
    expect(button.textContent).toBe('Copy');
  });

  it('copies the text of each figure into its own button', async () => {
    const clipboard = fakeClipboard();
    const { doc } = setup({ clipboard });
    doc.querySelectorAll('figure.cmd button')[1].click();
    await flush();
    expect(clipboard.writeText).toHaveBeenCalledWith(SECOND);
  });
});

describe('copy fallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('selects the command text and shows the hint when the clipboard API is missing', () => {
    const { win, doc } = setup();
    const button = doc.querySelector('figure.cmd button');
    button.click();

    const status = doc.querySelector('[data-region="copy-status"]');
    expect(status.textContent).toBe('Press Ctrl+C to copy');
    expect(button.textContent).toBe('Copy');
    expect(win.getSelection().toString()).toBe(FIRST);
  });

  it('selects the command text and shows the hint when the clipboard refuses', async () => {
    const clipboard = fakeClipboard(Promise.reject(new Error('NotAllowedError')));
    const { win, doc } = setup({ clipboard });
    doc.querySelectorAll('figure.cmd button')[1].click();
    await flush();

    expect(doc.querySelector('[data-region="copy-status"]').textContent)
      .toBe('Press Ctrl+C to copy');
    expect(win.getSelection().toString()).toBe(SECOND);
  });

  it('falls back when writeText throws synchronously', () => {
    const clipboard = {
      writeText: vi.fn(() => {
        throw new Error('insecure context');
      })
    };
    const { doc } = setup({ clipboard });
    doc.querySelector('figure.cmd button').click();
    expect(doc.querySelector('[data-region="copy-status"]').textContent)
      .toBe('Press Ctrl+C to copy');
  });
});
