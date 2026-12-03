import { describe, it, expect } from 'vitest';
import { loadHtml } from './helpers/page.js';

describe('smoke', () => {
  it('parses an inline HTML string without index.html present', () => {
    const doc = loadHtml(
      '<!doctype html><html><head><title>Smoke</title></head>' +
        '<body><main><h1>Hello</h1></main></body></html>'
    );
    expect(doc.title).toBe('Smoke');
    expect(doc.querySelector('main h1').textContent).toBe('Hello');
  });
});
