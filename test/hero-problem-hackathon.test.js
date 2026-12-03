import { describe, it, expect } from 'vitest';
import { loadPage } from './helpers/page.js';

const HACKATHON_URL = 'https://kiroween.devpost.com/';
const EMOJI = /\p{Extended_Pictographic}/gu;

describe('hero section (R2.1, R2.2, R2.3, R2.4, R9.1, R10.4)', () => {
  const doc = loadPage();
  const hero = doc.getElementById('hero');

  it('shows the h1 Graveyard BBS (R2.1)', () => {
    expect(hero.querySelector('h1').textContent.trim()).toBe('Graveyard BBS');
  });

  it('has a one-sentence description with the required facts (R2.2)', () => {
    const text = hero.querySelector('p.lead').textContent;
    expect(text).toMatch(/1990s Bulletin Board System/);
    expect(text).toMatch(/raised from the dead/);
    expect(text).toMatch(/AI agents work as callers/);
    expect(text).toMatch(/the human is the Sysop/);
    expect(text.match(/[.!?]/g)).toHaveLength(1);
  });

  it('has an aria-hidden ASCII logo (R2.1, R10.4)', () => {
    const logo = hero.querySelector('pre.ascii-logo');
    expect(logo).not.toBeNull();
    expect(logo.getAttribute('aria-hidden')).toBe('true');
    expect(logo.textContent.trim()).not.toBe('');
  });

  it('has an aria-hidden BBS status line (R2.4)', () => {
    const status = hero.querySelector('.status-line');
    expect(status).not.toBeNull();
    expect(status.getAttribute('aria-hidden')).toBe('true');
    expect(status.textContent).toMatch(/baud/);
  });

  it('has two calls to action to #start and #demo (R2.3)', () => {
    expect(hero.querySelector('a[href="#start"]')).not.toBeNull();
    expect(hero.querySelector('a[href="#demo"]')).not.toBeNull();
  });
});

describe('problem section (R3.1, R3.2, R3.3, R9.1)', () => {
  const doc = loadPage();
  const problem = doc.getElementById('problem');

  it('states that agents are fast and the human is the bottleneck (R3.1)', () => {
    const text = problem.textContent;
    expect(text).toMatch(/Agents are fast/);
    expect(text).toMatch(/The human is the bottleneck/);
  });

  it('names at least three pains, each with a consequence after a colon (R3.2)', () => {
    const items = [...problem.querySelectorAll('li')];
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const item of items) {
      const [pain, consequence] = item.textContent.split(/:(.+)/);
      expect(pain.trim()).not.toBe('');
      expect(consequence.trim()).not.toBe('');
    }
  });
});

describe('hackathon section (R6.1, R6.2, R6.3)', () => {
  const doc = loadPage();
  const section = doc.getElementById('hackathon');
  const link = section.querySelector(`a[href="${HACKATHON_URL}"]`);

  it('links to the Kiroween 2026 hackathon (R6.1)', () => {
    expect(link).not.toBeNull();
    expect(link.textContent).toMatch(/Kiroween 2026/);
  });

  it('opens in the same tab with rel noopener (R6.3)', () => {
    expect(link.hasAttribute('target')).toBe(false);
    expect(link.getAttribute('rel')).toBe('noopener');
  });

  it('states the Resurrection category and the Kiro Crew app entry (R6.2)', () => {
    const text = section.textContent;
    expect(text).toMatch(/Resurrection/);
    expect(text).toMatch(/Kiro Crew app/);
  });
});

describe('emoji rule (R9.4)', () => {
  const doc = loadPage();
  it('uses at most two emoji on any line of the hero, problem and hackathon sections', () => {
    for (const id of ['hero', 'problem', 'hackathon']) {
      const lines = doc.getElementById(id).textContent.split('\n');
      for (const line of lines) {
        expect((line.match(EMOJI) || []).length, `${id}: ${line}`).toBeLessThanOrEqual(2);
      }
    }
  });
});
