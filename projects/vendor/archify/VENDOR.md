# Archify, vendored

The diagrams in `yourlab/diagrams/*.json` are drawn by [Archify](https://github.com/tt-a1i/archify),
whose renderers live here unchanged. Licence: Apache-2.0 (`LICENSE`, `NOTICE`), with the MIT and
third-party notices it ships (`LICENSE-MIT`, `THIRD_PARTY_NOTICES.md`).

| | |
|---|---|
| Source | https://github.com/tt-a1i/archify |
| Version | 3.3.5 (tag `v3.3.5`) |
| Commit | `9045d28304f325409b5170198633bb653fc203b9` |
| Taken | 2026-12-09 |

## What is here, and why only this

The files the ten diagram renderers import, followed statically from
`renderers/<type>/render-<type>.mjs` (103 files), plus what they read at run time:

- `renderers/`, `scripts/check-render-output.mjs`, `explainer/{check,diagrams,inline,page-bundle,parse,revision}.mjs`,
  `explainer/reader.js`, `story/vendor/html-parser.mjs` — the renderers and their checks
- `assets/template.html` — Archify's reader page (fonts and viewer inlined), `assets/JetBrainsMono-OFL.txt`
- `locales/` — the reader's catalogs
- `schemas/` (the ten types and `common`), `references/authoring-defaults.md`, `examples/` (one per type) —
  not used by the renderers: they are what the platform gives the AI, as Archify gives its agents

Left out: the CLI (`bin/`), code analysis (`modules/`), story video, the explainer renderer, the
website, tests and benchmarks. Nothing here needs `npm install`.

## Local changes

- `locales/pt-PT.json` added and enrolled in `locales/manifest.json`: the reader's 542 messages in
  European Portuguese (placeholders checked against `en.json`). Upstream welcomes catalogs this way
  (`locales/README.md`); worth offering back.

Nothing else is edited. What the platform sets per render (locale, no footer, no remote logos,
the pinned repository) is set on a copy of the diagram in `lib/archify.js`, not here.

## How it runs

`lib/archify.js` runs `node renderers/<type>/render-<type>.mjs in.json out.html` in a child process
per render, in a temporary folder, with `ARCHIFY_DIAGNOSTIC_FORMAT=json` and — when the project has a
git clone — `ARCHIFY_REPO_ROOT`, so `sources` are verified against HEAD. Two renders at a time; pages
kept by content hash.

## Updating

1. `git clone --depth 1 --branch <tag> https://github.com/tt-a1i/archify` somewhere outside the repo.
2. Re-trace the imports of `archify/renderers/*/render-*.mjs` (excluding `explainer`) and copy that set,
   plus the files listed above, over this folder. Keep `locales/pt-PT.json` and its manifest entry;
   add any new keys from `en.json` to it.
3. `node --test projects/tests/archify.test.js` — every type must still draw.
4. Update the table above.
