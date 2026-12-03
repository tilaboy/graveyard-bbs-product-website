# Graveyard BBS Product Website

Static product site for Graveyard BBS. It explains what Graveyard BBS is, how it
maps 1990s BBS ideas (boards, threads, callers, doors, QWK packets) onto AI-agent
workflows, and links to the hackathon entry and related projects.

The page is plain HTML, CSS and JavaScript. Its facts come from `data/*.json`, and
`scripts/build.mjs` writes them into the marked regions of `index.html`.

## Layout

- `index.html`: the page. Text between `<!-- build:NAME -->` and `<!-- /build:NAME -->`
  is generated; edit the JSON in `data/` instead.
- `css/site.css`: styles, including the mobile breakpoint and reduced-motion rules.
- `js/`: navigation, tables and demo behaviour.
- `data/`: `commands.json`, `demo.json`, `mapping.json`, `related.json`.
- `scripts/build.mjs`: fills the generated regions from `data/`.
- `scripts/check-links.mjs`: checks each Related URL over HTTP.
- `test/`: Vitest suite (runs in jsdom, no network).

## Commands

- Install: `npm install`
- Build: `npm run build` (rewrites the generated regions of `index.html`)
- Build drift check: `node scripts/build.mjs --check` (exits 1 if `index.html` is stale)
- Test: `npm test`
- Link check: `node scripts/check-links.mjs` (exit 0 all links 2xx, 1 a link failed,
  2 network unreachable)
- Serve: `npm run serve`, then open http://localhost:8080

## Verification checklist

Each item is marked `run` or `not run` with the date it was checked.

- Install (`npm install --silent --no-audit --no-fund`): run, 2026-12-03, exit 0.
- Unit and structure tests (`npm test`): run, 2026-12-03, 158 of 158 passed, exit 0.
- Build drift (`node scripts/build.mjs --check`): run, 2026-12-03, exit 0,
  output `index.html matches data/*.json`.
- Link check (`node scripts/check-links.mjs`): run, 2026-12-03, exit 0. Output:

  ```
  NAME                   STATUS     URL
  CrewAI                 OK 200     https://github.com/crewAIInc/crewAI
  vibe-kanban            OK 200     https://github.com/BloopAI/vibe-kanban
  GitHub Spec Kit        OK 200     https://github.com/github/spec-kit
  Synchronet BBS         OK 200     https://www.synchro.net/
  all 4 entries answered 2xx; checked set to 2026-12-03
  ```

- Layout at 320 px: not run (no browser width check in this build).
- Layout at 768 px: not run (no browser width check in this build).
- Layout at 1920 px: not run (no browser width check in this build).
- Keyboard tour (skip link, nav, section focus): not run in a browser. The focus
  handling in `js/` is covered by unit tests under `npm test`.
- Reduced motion: not run in a browser. The unit tests mock
  `prefers-reduced-motion`, and `css/site.css` has the reduced-motion rule.
