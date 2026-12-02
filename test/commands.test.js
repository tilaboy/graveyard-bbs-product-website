import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Remove a trailing shell comment: a space, then `#`, then the rest of the line.
 * @param {string} line
 * @returns {string}
 */
function stripComment(line) {
  return line.replace(/ #.*$/, '').trimEnd();
}

/**
 * Split the README fixture into command blocks (separated by blank lines)
 * and strip trailing comments from every line.
 * @param {string} text
 * @returns {string[][]}
 */
function fixtureBlocks(text) {
  return text
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .map(stripComment)
        .filter((line) => line.trim() !== '')
    )
    .filter((block) => block.length > 0);
}

const fixture = readFileSync(resolve(root, 'test', 'fixtures', 'readme-commands.txt'), 'utf8');
const commands = JSON.parse(readFileSync(resolve(root, 'data', 'commands.json'), 'utf8'));

describe('start-section commands match the README (R8.2)', () => {
  it('the fixture holds the two install blocks', () => {
    expect(fixtureBlocks(fixture)).toHaveLength(2);
  });

  it('commands.json has one block per README install path, in the same order', () => {
    expect(commands.blocks.map((block) => block.title)).toEqual([
      'Install the Kiro Crew app',
      'Run without Kiro Crew',
    ]);
  });

  it('every command line equals the README line after trailing comments are removed', () => {
    const expected = fixtureBlocks(fixture);
    expect(commands.blocks.map((block) => block.lines)).toEqual(expected);
  });

  it('no shell comment is shown on the site', () => {
    for (const block of commands.blocks) {
      for (const line of block.lines) {
        expect(line).not.toMatch(/ #/);
      }
    }
  });

  it('excludes the moderator and judge caller blocks', () => {
    const shown = commands.blocks.flatMap((block) => block.lines).join('\n');
    expect(shown).not.toMatch(/caller add moderator|caller rotate moderator|moderator\.mjs loop/);
  });
});
