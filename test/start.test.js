import { describe, it, expect } from 'vitest';
import { loadPage } from './helpers/page.js';

const REPO_URL = 'https://github.com/tilaboy/Graveyard-BBS';
const EMOJI = /\p{Extended_Pictographic}/gu;

describe('start section requirements (R8.3, R8.4)', () => {
  const doc = loadPage();
  const section = doc.getElementById('start');

  it('lists Node 22+, git and Kiro Crew for the app path (R8.3)', () => {
    const items = [...section.querySelectorAll('#start-requirements ~ ul li')].map((li) =>
      li.textContent.trim()
    );
    expect(items.some((t) => /Node 22\+/.test(t))).toBe(true);
    expect(items.some((t) => /^git\b/.test(t))).toBe(true);
    expect(items.some((t) => /Kiro Crew/.test(t) && /app path/.test(t))).toBe(true);
  });

  it('warns not to run bare npx graveyard (R8.4)', () => {
    const warning = [...section.querySelectorAll('p')].find((p) =>
      p.textContent.includes('npx graveyard')
    );
    expect(warning).toBeDefined();
    expect(warning.textContent).toMatch(/do not run bare/i);
    expect(warning.querySelector('code').textContent).toBe('npx graveyard');
  });
});

describe('start section headings (R8.1)', () => {
  const doc = loadPage();
  const section = doc.getElementById('start');

  it('has the two path headings in the h3 elements', () => {
    const headings = [...section.querySelectorAll('h3')].map((h) => h.textContent.trim());
    expect(headings).toContain('Install the Kiro Crew app');
    expect(headings).toContain('Run without Kiro Crew');
  });
});

describe('start section repository link (R8.8)', () => {
  const doc = loadPage();
  const section = doc.getElementById('start');

  it('links to the GitHub repository in the same tab with rel noopener', () => {
    const link = section.querySelector(`a[href="${REPO_URL}"]`);
    expect(link).not.toBeNull();
    expect(link.hasAttribute('target')).toBe(false);
    expect(link.getAttribute('rel')).toBe('noopener');
  });
});

describe('start section build markers (R8.2 placement)', () => {
  const doc = loadPage();
  const section = doc.getElementById('start');

  it('keeps the build:commands markers and no commands outside them', () => {
    const comments = [...section.childNodes].filter((n) => n.nodeType === 8).map((n) => n.data.trim());
    expect(comments).toContain('build:commands');
    expect(comments).toContain('/build:commands');
    expect(section.textContent).not.toMatch(/kirocrew app install/);
    expect(section.textContent).not.toMatch(/npm ci/);
    expect(section.querySelector('pre, figure.cmd')).toBeNull();
  });
});

describe('emoji rule (R9.1, R9.4)', () => {
  const doc = loadPage();
  const section = doc.getElementById('start');

  it('keeps at most two emoji per line in the start section', () => {
    for (const line of section.textContent.split('\n')) {
      expect((line.match(EMOJI) || []).length, line).toBeLessThanOrEqual(2);
    }
  });

  it('pairs the warning emoji with a word', () => {
    const text = section.textContent;
    expect(text).toMatch(/Warning:/);
  });
});
