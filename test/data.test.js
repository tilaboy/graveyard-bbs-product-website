import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_CONCEPTS = [
  'Board',
  'Thread',
  'Caller',
  'Sysop',
  'Door',
  'Lock',
  'Bulletin',
  'QWK/REP packet',
  '??? page',
  'Event log',
];
const ROW_FIELDS = ['concept', 'bbs', 'graveyard', 'fixes'];

/**
 * Check a parsed mapping document. Returns a list of problems (empty when valid).
 * @param {unknown} doc
 * @returns {string[]}
 */
function mappingProblems(doc) {
  const problems = [];
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.rows)) {
    return ['rows must be an array'];
  }
  if (doc.rows.length === 0) problems.push('rows is empty');
  for (const [i, row] of doc.rows.entries()) {
    for (const field of ROW_FIELDS) {
      if (typeof row?.[field] !== 'string' || row[field].trim() === '') {
        problems.push(`row ${i} is missing string field "${field}"`);
      }
    }
  }
  const concepts = doc.rows.map((row) => row?.concept);
  for (const required of REQUIRED_CONCEPTS) {
    if (!concepts.includes(required)) problems.push(`missing required row "${required}"`);
  }
  return problems;
}

/**
 * Parse a JSON string and validate it as a mapping document.
 * Throws on invalid JSON or on a schema problem.
 * @param {string} text
 */
function loadMapping(text) {
  const doc = JSON.parse(text);
  const problems = mappingProblems(doc);
  if (problems.length) throw new Error(problems.join('; '));
  return doc;
}

describe('data/mapping.json', () => {
  const text = readFileSync(resolve(root, 'data', 'mapping.json'), 'utf8');

  it('is valid JSON with the four-field row schema', () => {
    expect(() => JSON.parse(text)).not.toThrow();
    expect(mappingProblems(JSON.parse(text))).toEqual([]);
  });

  it('contains every required concept row (R4.2)', () => {
    const concepts = JSON.parse(text).rows.map((row) => row.concept);
    for (const required of REQUIRED_CONCEPTS) {
      expect(concepts).toContain(required);
    }
  });

  it('loadMapping accepts the committed file', () => {
    expect(() => loadMapping(text)).not.toThrow();
  });
});

describe('mapping validation rejects bad input', () => {
  it('fails on invalid JSON', () => {
    expect(() => loadMapping('{ "rows": [ ')).toThrow(SyntaxError);
    expect(() => loadMapping('not json')).toThrow();
  });

  it('fails when a required row is missing', () => {
    const doc = JSON.parse(readFileSync(resolve(root, 'data', 'mapping.json'), 'utf8'));
    doc.rows = doc.rows.filter((row) => row.concept !== 'Lock');
    expect(() => loadMapping(JSON.stringify(doc))).toThrow(/missing required row "Lock"/);
  });

  it('fails when a row field is empty or not a string', () => {
    expect(() =>
      loadMapping(JSON.stringify({ rows: [{ concept: 'Board', bbs: '', graveyard: 'x', fixes: 3 }] }))
    ).toThrow(/bbs|fixes/);
  });

  it('fails when rows is not an array', () => {
    expect(() => loadMapping('{"rows": {}}')).toThrow(/rows must be an array/);
  });
});
