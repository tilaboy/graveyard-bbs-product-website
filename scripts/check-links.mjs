#!/usr/bin/env node
// Checks each Related entry URL in data/related.json with an HTTP GET (R7.4).
// Exit 0: every entry answered 2xx. On pass, writes today's date to `checked`.
// Exit 1: at least one entry answered with a non-2xx status. Nothing is written.
// Exit 2: no entry got any status (network unreachable). Nothing is written.
// Not part of `npm test`: tests must not need the network.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = resolve(root, 'data', 'related.json');
const TIMEOUT_MS = 10_000;
const USER_AGENT = 'graveyard-bbs-product-website-link-check/0.1 (+https://github.com/tilaboy/Graveyard-BBS)';

/**
 * GET one URL. Returns { status, error } where status is the final HTTP status
 * after redirects, or null when no response arrived.
 */
async function check(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Drain the body so the connection is released.
    await res.body?.cancel();
    return { status: res.status, error: null };
  } catch (err) {
    const cause = err?.cause?.code || err?.name || String(err);
    return { status: null, error: cause };
  }
}

function pad(text, width) {
  const s = String(text);
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

async function main() {
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));
  const entries = data.entries ?? [];
  if (entries.length === 0) {
    console.error('no entries in data/related.json');
    return 1;
  }

  const results = [];
  for (const entry of entries) {
    results.push({ entry, ...(await check(entry.url)) });
  }

  console.log(`${pad('NAME', 22)} ${pad('STATUS', 10)} URL`);
  for (const r of results) {
    const state = r.status !== null ? String(r.status) : `no response (${r.error})`;
    const ok = r.status !== null && r.status >= 200 && r.status < 300;
    console.log(`${pad(r.entry.name, 22)} ${pad(ok ? 'OK ' + r.status : state, 10)} ${r.entry.url}`);
  }

  const failed = results.filter((r) => !(r.status >= 200 && r.status < 300));
  const anyStatus = results.some((r) => r.status !== null);

  if (failed.length === 0) {
    data.checked = new Date().toISOString().slice(0, 10);
    writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n');
    console.log(`all ${results.length} entries answered 2xx; checked set to ${data.checked}`);
    return 0;
  }
  if (!anyStatus) {
    console.log('network unreachable: no entry got an HTTP status; entries stay checked: null');
    return 2;
  }
  console.log(
    `${failed.length} entr${failed.length === 1 ? 'y' : 'ies'} did not answer 2xx: ` +
      failed.map((r) => r.entry.name).join(', ')
  );
  return 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(err);
    process.exitCode = 1;
  }
);
