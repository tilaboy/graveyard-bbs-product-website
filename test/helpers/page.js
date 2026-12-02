import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Parse an HTML string into a DOM document (jsdom).
 * @param {string} html
 * @returns {Document}
 */
export function loadHtml(html) {
  return new JSDOM(html).window.document;
}

/**
 * Read index.html from the repo root and parse it.
 * @returns {Document}
 */
export function loadPage() {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  return loadHtml(html);
}
