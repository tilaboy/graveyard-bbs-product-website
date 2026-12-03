import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(resolve(root, 'data', 'related.json'), 'utf8'));

const KINDS = ['orchestration', 'task-board', 'spec-driven', 'retro-bbs'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

describe('data/related.json schema (R7.1, R7.2, R7.3)', () => {
  it('has checked set to a date or null', () => {
    expect(data.checked === null || DATE.test(data.checked)).toBe(true);
  });

  it('has at least four entries', () => {
    expect(Array.isArray(data.entries)).toBe(true);
    expect(data.entries.length).toBeGreaterThanOrEqual(4);
  });

  it('covers each of the four required kinds', () => {
    const kinds = new Set(data.entries.map((e) => e.kind));
    for (const kind of KINDS) {
      expect(kinds.has(kind), `missing kind ${kind}`).toBe(true);
    }
  });

  it.each(data.entries.map((e, i) => [i, e.name]))(
    'entry %i (%s) has name, https url, what and difference',
    (i) => {
      const e = data.entries[i];
      expect(typeof e.name).toBe('string');
      expect(e.name.trim().length).toBeGreaterThan(0);
      expect(KINDS).toContain(e.kind);
      expect(typeof e.url).toBe('string');
      expect(e.url.startsWith('https://')).toBe(true);
      expect(() => new URL(e.url)).not.toThrow();
      for (const field of ['what', 'difference']) {
        expect(typeof e[field]).toBe('string');
        expect(e[field].trim().length, field).toBeGreaterThan(0);
        expect(e[field].includes('\n'), `${field} is one line`).toBe(false);
      }
    }
  );

  it('has no duplicate urls', () => {
    const urls = data.entries.map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
