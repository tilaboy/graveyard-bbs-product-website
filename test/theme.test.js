import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const themeCss = read('css/theme.css');
const siteCss = read('css/site.css');

/**
 * Minimal CSS parser. Strips comments, then returns a tree:
 * { prelude, decls: ['prop: value', ...], children: [...] }.
 * Every declaration in the fixtures ends with a semicolon.
 */
function parseCss(source) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  function block() {
    const node = { prelude: '', decls: [], children: [] };
    let buf = '';
    while (i < css.length) {
      const c = css[i++];
      if (c === '{') {
        const child = block();
        child.prelude = buf.trim();
        node.children.push(child);
        buf = '';
      } else if (c === '}') {
        break;
      } else if (c === ';') {
        if (buf.trim()) node.decls.push(buf.trim());
        buf = '';
      } else {
        buf += c;
      }
    }
    return node;
  }
  return block();
}

function allNodes(node, out = []) {
  for (const child of node.children) {
    out.push(child);
    allNodes(child, out);
  }
  return out;
}

// Style rules (not at-rules) under `node` whose selector list contains `selector` exactly.
function rulesWith(node, selector) {
  return allNodes(node).filter(
    (n) =>
      !n.prelude.startsWith('@') &&
      n.prelude.split(',').map((s) => s.trim()).includes(selector)
  );
}

function mediaWith(node, query) {
  const want = query.replace(/\s/g, '').toLowerCase();
  return allNodes(node).filter((n) => n.prelude.replace(/\s/g, '').toLowerCase() === want);
}

// Values of `prop` across the declarations of the given rules.
function valuesOf(rules, prop) {
  const values = [];
  for (const rule of rules) {
    for (const decl of rule.decls) {
      const at = decl.indexOf(':');
      if (at > 0 && decl.slice(0, at).trim().toLowerCase() === prop) {
        values.push(decl.slice(at + 1).trim());
      }
    }
  }
  return values;
}

// Colour tokens from the :root block of theme.css.
const themeTree = parseCss(themeCss);
const COLOURS = {};
for (const decl of rulesWith(themeTree, ':root').flatMap((r) => r.decls)) {
  const match = decl.match(/^(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})$/);
  if (match) COLOURS[match[1]] = match[2];
}

function luminance(hex) {
  const n = hex.slice(1);
  const channels = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const siteTree = parseCss(siteCss);

describe('theme.css colours (R9.2, R10.1)', () => {
  it('defines the nine Theme custom properties as hex colours', () => {
    expect(Object.keys(COLOURS).sort()).toEqual(
      ['--accent', '--bg', '--error', '--fg', '--link', '--muted', '--ok', '--panel', '--rule'].sort()
    );
  });

  it.each([
    ['--fg', '--bg'],
    ['--muted', '--bg'],
    ['--link', '--bg'],
    ['--accent', '--bg'],
    ['--error', '--bg'],
    ['--ok', '--bg'],
    ['--fg', '--panel'],
    ['--muted', '--panel'],
    ['--link', '--panel'],
    ['--accent', '--panel'],
    ['--error', '--panel'],
    ['--ok', '--panel'],
  ])('text %s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(COLOURS[fg], COLOURS[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['--rule', '--bg'],
    ['--rule', '--panel'],
  ])('non-text %s on %s is at least 3:1', (fg, bg) => {
    expect(contrast(COLOURS[fg], COLOURS[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe('single colour source (R9.2)', () => {
  const colourLiteral = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
  const namedColour = /(?<![\w-])(?:black|white|red|green|blue|yellow|orange|purple|cyan|magenta|gr[ae]y|silver|maroon|navy|teal|olive|lime|aqua|fuchsia)(?![\w-])/i;

  it('site.css has no colour literals', () => {
    expect(siteCss).not.toMatch(colourLiteral);
    expect(siteCss).not.toMatch(namedColour);
  });

  it('theme.css colour literals sit only in the :root block', () => {
    const outsideRoot = themeCss.replace(/:root\s*\{[\s\S]*?\}/, '');
    expect(outsideRoot.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(colourLiteral);
  });

  it('every var() in site.css is defined in theme.css', () => {
    const used = [...siteCss.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(COLOURS, name).toHaveProperty(name);
    }
  });
});

describe('reduced motion (R9.6)', () => {
  it('has a prefers-reduced-motion block that stops animation and transition', () => {
    const blocks = mediaWith(siteTree, '@media (prefers-reduced-motion: reduce)');
    expect(blocks).toHaveLength(1);
    const rules = allNodes(blocks[0]);
    expect(valuesOf(rules, 'animation')).toEqual(expect.arrayContaining(['none !important']));
    expect(valuesOf(rules, 'transition')).toEqual(expect.arrayContaining(['none !important']));
    expect(valuesOf(rules, 'scroll-behavior')).toEqual(expect.arrayContaining(['auto !important']));
  });

  it('declares the fog, bats and cursor animations that the block switches off', () => {
    expect(siteCss).toMatch(/@keyframes drift\b/);
    expect(siteCss).toMatch(/@keyframes bats-fly\b/);
    expect(siteCss).toMatch(/@keyframes blink\b/);
  });

  it('keeps the cursor blink at 1 Hz or slower', () => {
    expect(valuesOf(rulesWith(siteTree, '.cursor'), 'animation')).toEqual(
      expect.arrayContaining([expect.stringMatching(/^blink 1s steps\(1\)/)])
    );
  });
});

describe('type and column widths (R9.3)', () => {
  it('uses a monospace stack, 80ch text and a 96ch column', () => {
    expect(valuesOf(rulesWith(siteTree, 'html'), 'font-family')[0]).toMatch(/monospace/);
    expect(valuesOf(allNodes(siteTree), 'max-width')).toEqual(
      expect.arrayContaining(['80ch', '96ch'])
    );
  });
});

describe('focus and skip link (R10.2)', () => {
  it('has a visible focus ring in the accent colour', () => {
    const rules = rulesWith(siteTree, ':focus-visible');
    expect(valuesOf(rules, 'outline')).toEqual(expect.arrayContaining(['3px solid var(--accent)']));
  });

  it('keeps the skip link off screen until focused', () => {
    expect(valuesOf(rulesWith(siteTree, '.skip'), 'left')).toEqual(['-9999px']);
    expect(rulesWith(siteTree, '.skip:focus')).not.toHaveLength(0);
  });
});

describe('no horizontal scroll (R10.5)', () => {
  it('sets box-sizing: border-box on every element', () => {
    expect(valuesOf(rulesWith(siteTree, '*'), 'box-sizing')).toEqual(['border-box']);
  });

  it('caps images, SVG, video and iframes at 100%', () => {
    const rules = rulesWith(siteTree, 'img');
    expect(valuesOf(rules, 'max-width')).toEqual(['100%']);
    for (const tag of ['svg', 'video', 'iframe']) {
      expect(valuesOf(rulesWith(siteTree, tag), 'max-width')).toEqual(['100%']);
    }
  });

  it('wraps long code and URLs with overflow-wrap: anywhere', () => {
    expect(valuesOf(rulesWith(siteTree, 'code'), 'overflow-wrap')).toEqual(['anywhere']);
    expect(valuesOf(rulesWith(siteTree, 'a'), 'overflow-wrap')).toEqual(['anywhere']);
  });

  it('stacks tables into blocks under 40em', () => {
    const media = mediaWith(siteTree, '@media (max-width: 40em)');
    expect(media).toHaveLength(1);
    const rules = allNodes(media[0]);
    for (const selector of ['table', 'tr', 'th', 'td']) {
      expect(valuesOf(rulesWith(media[0], selector), 'display')).toEqual(['block']);
    }
    expect(rules.length).toBeGreaterThan(0);
    expect(valuesOf(rulesWith(media[0], 'td::before'), 'content')).toEqual(['attr(data-label)']);
  });

  it('scrolls command blocks on the x axis', () => {
    expect(valuesOf(rulesWith(siteTree, '.cmd pre'), 'overflow-x')).toEqual(['auto']);
  });
});
