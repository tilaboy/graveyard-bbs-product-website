import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tablesSource = readFileSync(resolve(root, 'js', 'tables.js'), 'utf8');

const FIXTURE = `<!doctype html><html><body>
  <section id="mapping" aria-labelledby="mapping-title">
    <h2 id="mapping-title" tabindex="-1">BBS to agent mapping</h2>
    <div data-region="mapping">
      <ul class="fallback" data-fallback><li>FALLBACK MAPPING ROW</li></ul>
    </div>
  </section>
  <section id="related" aria-labelledby="related-title">
    <h2 id="related-title" tabindex="-1">Related projects</h2>
    <div data-region="related">
      <ul class="fallback" data-fallback><li>FALLBACK RELATED ENTRY</li></ul>
    </div>
  </section>
</body></html>`;

const MAPPING = {
  rows: [
    {
      concept: 'Board',
      bbs: 'A message area on the board, for one topic',
      graveyard: 'A topic area with its own pipeline',
      fixes: 'Work from many projects lands in one place'
    },
    {
      concept: 'Thread',
      bbs: 'A topic in a message base, with replies in order',
      graveyard: 'One task. The root post is the goal',
      fixes: "Can't see what was done"
    }
  ]
};

const RELATED = {
  checked: '2026-12-02',
  entries: [
    {
      name: 'CrewAI',
      kind: 'orchestration',
      url: 'https://github.com/crewAIInc/crewAI',
      what: 'An open-source framework for orchestrating teams of agents.',
      difference: 'Graveyard BBS logs every hand-off as a thread post.'
    },
    {
      name: 'Synchronet BBS',
      kind: 'retro-bbs',
      url: 'https://www.synchro.net/',
      what: 'Open-source bulletin board software.',
      difference: 'Graveyard BBS applies BBS vocabulary to AI agents.'
    }
  ]
};

/** Parse the fixture in a jsdom window and run js/tables.js there as a classic script. */
function setup() {
  const dom = new JSDOM(FIXTURE, { runScripts: 'outside-only', url: 'https://example.test/' });
  dom.window.eval(tablesSource);
  return dom.window;
}

function ok(body) {
  return { ok: true, status: 200, json: () => Promise.resolve(body) };
}

function status(code) {
  return { ok: false, status: code, json: () => Promise.resolve({}) };
}

function badJson() {
  return { ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token')) };
}

/** A fetch stub: answers by URL, records each URL it was asked for. */
function stubFetch(answers) {
  const calls = [];
  const fn = (url) => {
    calls.push(url);
    const answer = answers[url];
    if (answer instanceof Error) {
      return Promise.reject(answer);
    }
    return Promise.resolve(answer || status(404));
  };
  return { fn, calls };
}

function regions(win) {
  return {
    mapping: win.document.querySelector('[data-region="mapping"]'),
    related: win.document.querySelector('[data-region="related"]')
  };
}

describe('js/tables.js mapping table (R4.3, R4.4, R4.5)', () => {
  it('renders one body row per data row, from the data file (R4.3)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const rows = regions(win).mapping.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('th').textContent).toBe('Board');
    expect(rows[1].querySelector('th').textContent).toBe('Thread');
    expect(rows[1].querySelectorAll('td')[1].textContent).toBe('One task. The root post is the goal');
    expect(regions(win).mapping.getAttribute('data-state')).toBe('live');
  });

  it('shows the rows of a changed data file without touching the markup (R4.3)', async () => {
    const win = setup();
    const changed = { rows: [{ concept: 'Door', bbs: 'Outside program', graveyard: 'A tool the server runs', fixes: 'Unchecked claims' }] };
    const stub = stubFetch({ 'data/mapping.json': ok(changed), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const rows = regions(win).mapping.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].querySelector('th').textContent).toBe('Door');
  });

  it('is a real table with header cells, scope attributes and stacking labels (R4.5)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const table = regions(win).mapping.querySelector('table');
    expect(table).not.toBeNull();
    const headers = [...table.querySelectorAll('thead th')];
    expect(headers.map((th) => th.textContent)).toEqual([
      'Concept', '1990s BBS', 'Graveyard BBS', 'What it fixes'
    ]);
    for (const th of headers) {
      expect(th.getAttribute('scope')).toBe('col');
    }
    for (const th of table.querySelectorAll('tbody th')) {
      expect(th.getAttribute('scope')).toBe('row');
    }
    const cell = table.querySelector('tbody td');
    expect(cell.getAttribute('data-label')).toBe('1990s BBS');
  });

  it('keeps the fallback list when fetch rejects (R4.4)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': new TypeError('Failed to fetch'), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const mapping = regions(win).mapping;
    expect(mapping.querySelector('table')).toBeNull();
    expect(mapping.querySelector('[data-fallback]').textContent).toBe('FALLBACK MAPPING ROW');
    expect(mapping.getAttribute('data-state')).toBe('fallback');
  });

  it('keeps the fallback list on a non-2xx status (R4.4)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': status(500), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    expect(regions(win).mapping.querySelector('table')).toBeNull();
    expect(regions(win).mapping.getAttribute('data-state')).toBe('fallback');
  });

  it('keeps the fallback list on bad JSON (R4.4)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': badJson(), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    expect(regions(win).mapping.querySelector('[data-fallback]').textContent).toBe('FALLBACK MAPPING ROW');
    expect(regions(win).mapping.getAttribute('data-state')).toBe('fallback');
  });

  it.each([
    ['no rows array', {}],
    ['empty rows', { rows: [] }],
    ['row missing a field', { rows: [{ concept: 'Board', bbs: 'x', graveyard: 'y' }] }],
    ['row with a non-string field', { rows: [{ concept: 'Board', bbs: 1, graveyard: 'y', fixes: 'z' }] }],
    ['null data', null]
  ])('keeps the fallback list on invalid mapping data: %s (R4.4)', async (_label, body) => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(body), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const mapping = regions(win).mapping;
    expect(mapping.querySelector('table')).toBeNull();
    expect(mapping.querySelector('[data-fallback]').textContent).toBe('FALLBACK MAPPING ROW');
    expect(mapping.getAttribute('data-state')).toBe('fallback');
  });

  it('renders text with textContent, so markup in data stays text (no innerHTML)', async () => {
    const win = setup();
    const hostile = { rows: [{ concept: '<img src=x onerror="alert(1)">Board', bbs: '<b>bold</b>', graveyard: 'g', fixes: 'f' }] };
    const stub = stubFetch({ 'data/mapping.json': ok(hostile), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const mapping = regions(win).mapping;
    expect(mapping.querySelector('img')).toBeNull();
    expect(mapping.querySelector('b')).toBeNull();
    expect(mapping.querySelector('tbody th').textContent).toBe('<img src=x onerror="alert(1)">Board');
  });

  it('does not use innerHTML or other markup-parsing APIs', () => {
    expect(tablesSource).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });
});

describe('js/tables.js related list (R7.2, R7.6, R11.2)', () => {
  it('renders each entry as a card with name link, what and difference (R7.2)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const region = regions(win).related;
    const cards = region.querySelectorAll('ul.related-list > li');
    expect(cards.length).toBe(2);
    const link = cards[0].querySelector('a');
    expect(link.textContent).toBe('CrewAI');
    expect(link.getAttribute('href')).toBe('https://github.com/crewAIInc/crewAI');
    expect(cards[0].textContent).toContain('An open-source framework for orchestrating teams of agents.');
    expect(cards[0].textContent).toContain('Graveyard BBS logs every hand-off as a thread post.');
    expect(region.getAttribute('data-state')).toBe('live');
    expect(region.querySelector('[data-fallback]')).toBeNull();
  });

  it('keeps the fallback list when the related file is missing (R7.6)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': status(404) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const region = regions(win).related;
    expect(region.querySelector('ul.related-list')).toBeNull();
    expect(region.querySelector('[data-fallback]').textContent).toBe('FALLBACK RELATED ENTRY');
    expect(region.getAttribute('data-state')).toBe('fallback');
  });

  it.each([
    ['empty entries', { entries: [] }],
    ['entry without a name', { entries: [{ url: 'https://example.org/', what: 'a', difference: 'b' }] }],
    ['plain http link', { entries: [{ name: 'X', url: 'http://example.org/', what: 'a', difference: 'b' }] }],
    ['javascript link', { entries: [{ name: 'X', url: 'javascript:alert(1)', what: 'a', difference: 'b' }] }],
    ['unparseable link', { entries: [{ name: 'X', url: 'not a url', what: 'a', difference: 'b' }] }]
  ])('keeps the fallback list on invalid related data: %s (R7.6)', async (_label, body) => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': ok(body) });
    await win.GraveyardTables.init(win.document, stub.fn);
    const region = regions(win).related;
    expect(region.querySelector('ul.related-list')).toBeNull();
    expect(region.querySelector('[data-fallback]').textContent).toBe('FALLBACK RELATED ENTRY');
    expect(region.getAttribute('data-state')).toBe('fallback');
  });

  it('keeps the mapping live when only the related file fails (independent regions)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': new TypeError('Failed to fetch') });
    await win.GraveyardTables.init(win.document, stub.fn);
    expect(regions(win).mapping.querySelector('table')).not.toBeNull();
    expect(regions(win).mapping.getAttribute('data-state')).toBe('live');
    expect(regions(win).related.getAttribute('data-state')).toBe('fallback');
  });

  it('loads both files with relative fetch URLs, not root-absolute or localhost (R11.2)', async () => {
    const win = setup();
    const stub = stubFetch({ 'data/mapping.json': ok(MAPPING), 'data/related.json': ok(RELATED) });
    await win.GraveyardTables.init(win.document, stub.fn);
    expect(stub.calls.sort()).toEqual(['data/mapping.json', 'data/related.json']);
    for (const url of stub.calls) {
      expect(url.startsWith('/')).toBe(false);
      expect(url).not.toMatch(/localhost/);
    }
  });
});
