# Contributing to devatlas

Thanks for the interest! Here's what helps.

## Report a problem

- A wrong detail on your card (city, region, what's shown)? Open an **Update me** issue — the bot handles it.
- Don't want to be listed at all? **Remove me** — that's honored permanently, even if your profile says Ghana.
- A bug in the site or indexer? Open a regular issue with what you did and what you expected.

## Code

```sh
npm install
npm run typecheck && npm test   # everything must be green before a PR
npm run dev
```

The Go indexer has its own tests: `go test ./indexer`.

Ground rules:

- Keep it dependency-light: the runtime app ships no data-fetching backend, and the Go indexer must stay stdlib-only.
- Pure logic lives in `src/lib/` and `scripts/lib/` and gets unit tests; UI stays thin.
- Issue text is untrusted input — anything a submission writes must pass through the validators in
  `scripts/lib/submission.mjs`. Don't add new paths from issue text to data files.
- Match the existing style: mono aesthetic, lucide icons only (no glyph arrows or emoji in the UI),
  `#globe { touch-action: pan-y }` stays.

## Data

- Don't hand-edit `data/gh.json` — it's indexer-written. People data changes go through the issue forms
  (`data/manual.json` / `data/exclude.json` are bot-written too).
- Adding a city: `ghanaCities` in `indexer/main.go`. The test suite fails if the region list ever drifts
  between the issue form, `data/regions.json` and the indexer.

## License

MIT — by contributing you agree your contributions are licensed the same way.
