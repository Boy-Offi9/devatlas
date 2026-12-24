# Contributing

Found a bug or something wrong on the site? Open an issue. If it's about *your* listing (wrong city, wrong region, don't want something shown) — use the **Update me** issue form instead, the bot handles those. Don't want to be listed at all? **Remove me**, and that's honored for good.

## Dev setup

```sh
npm install
npm run typecheck && npm test
npm run dev
```

The Go indexer has its own tests: `go test ./indexer`.

Before any PR:

- Tests green. Pure logic lives in `src/lib/` and `scripts/lib/` with unit tests; UI stays thin.
- Keep dependencies out. No backend, and the Go indexer stays stdlib-only.
- Issue text is untrusted. Anything the bot writes to data files must go through `scripts/lib/submission.mjs` — don't add shortcuts around it.
- Icons: lucide only, no glyph arrows or emoji in the UI. Keep `#globe { touch-action: pan-y }`.

## Data

Don't hand-edit `data/gh.json` — the indexer owns it. People data changes go through the issue forms (`manual.json` / `exclude.json` are bot-written too). Adding a city = `ghanaCities` in `indexer/main.go`; a test fails if the region lists ever drift apart.

MIT, same as the repo.
