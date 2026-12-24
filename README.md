# devatlas

[![ci](https://github.com/Boy-Offi9/devatlas/actions/workflows/ci.yml/badge.svg)](https://github.com/Boy-Offi9/devatlas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![data](https://img.shields.io/badge/backend-none-8b95a5.svg)
![tracking](https://img.shields.io/badge/tracking-none-8b95a5.svg)

**Live: [devatlas-xi.vercel.app](https://devatlas-xi.vercel.app)**

An open index of where developers build. **Homed in Ghana, built to grow:** the
data model, the bot, the site and the dataset format are country-agnostic —
only the per-country layer (city list, region map, globe outline) is local, and
Ghana is the first one filled in. No backend, no sign-in, no tracking.
Spin the globe, click Ghana to zoom in, pick a region, tap anyone for their stat card.

![devatlas — the globe, search and region index](docs/screenshot.png)

What's shared vs local today: the Innovation Graph tab is already country-agnostic
(it reads any economy: `ECONOMY=KE npm run context`). Widening the index itself to
another country means adding its city list, globe outline and region centres —
the roadmap for that lives in [`docs/research.md`](docs/research.md).

```
src/                React 19 + TypeScript app (Vite)
  globe/            canvas globe engine (+ Natural Earth land)
  lib/              query, ranking, routing, theme — pure, unit-tested
  components/       Globe, DevList, DevCard
indexer/            Go, no dependencies — GitHub → data/gh.json
scripts/            submissions processor · Innovation Graph fetch · data sync
docs/               research.md — prior art, method notes, roadmap
data/               gh.json (the dataset, indexer-written) · context.json · manual/exclude lists
.github/workflows/  ci.yml · refresh-data.yml (weekly re-index) · submissions.yml
```

## Develop

```sh
npm install
npm run dev          # http://localhost:5173
npm run typecheck && npm test
npm run build        # → dist/   (fetches /data/gh.json at runtime)
npm run build:artifact   # → dist-artifact/index.html, one file with the dataset inlined
```

Themes: the dots in the header, or `?theme=night` (paper · archive · night · blue · pink).
Deep links: `#bono-east` (a region), `#all`, `#dev-<login>` (opens that developer’s card).

## Ghana at a glance

The “All of Ghana” view opens with a stats strip computed from the dataset itself:
developer count, regions, total followers, how many have 100+ followers, and a
clickable bar per region. A “most-used languages” block appears automatically once
enough developers carry language data (i.e. after an indexer v0.4 run).

## Insights

- **Our index** (default tab): totals, concentration (“Greater Accra holds N% of the index; the top 10
  developers hold M% of all followers”), a bar per region, and — once the data has them — activity
  (“pushed in the last 90 days”), join-year chart and most-used languages.
- **Ghana on GitHub** tab: country-wide numbers from GitHub’s open Innovation Graph (`data/context.json`):
  developer accounts, pushes, repos, orgs with year-over-year change, growth sparkline, top languages,
  top collaborating economies, and how much of that the index covers. Refresh with `npm run context`
  (no token needed; the weekly workflow does it too).
- Region view adds a panel: share of Ghana’s index, rank by developers and followers, average followers.

Research behind these choices, and what’s still missing: [`docs/research.md`](docs/research.md).

## Getting listed — and opting out

People are found from the location on their public GitHub profile. For everyone else:

- **Add me** — the *Add yourself* button (or `#add-me`) takes a username, city and region, checks the account
  exists on GitHub, and opens a prefilled **Add me** issue. A workflow (`.github/workflows/submissions.yml`)
  verifies the issue was opened **by the same account** (that's the proof it's really them), enriches the entry
  (bio, languages, stars, joined year, company/website) from their public profile, writes it to `data/manual.json`,
  comments, and closes the issue. The indexer merges `manual.json` first — the developer's own city/region wins
  and they needn't pass the "looks Ghanaian" profile check. Entries show a "location added by the developer" marker.
- **Update me** — change your city, region or what-to-show toggles without re-listing; blank fields keep the
  current value, and untouched toggles carry over.
- **What may we show?** — every submission form has opt-out toggles for bio, languages, stars, joined year and
  company/website. Followers and repos always appear — they're what the ranking is built on. Preferences are
  stored and re-applied at build time, even after the weekly sweep re-fetches everything.
- **Nominating someone else** is held for review; a maintainer adds the `approved` label to proceed.
- **Duplicate guard** — a request for an account that already has an open add-me/update-me issue is rejected
  with a `duplicate` label pointing at the other issue, so two workflows never race on the same login.
- **Remove me** — an issue from the account itself deletes any manual entry and adds the login to
  `data/exclude.json`, which the weekly search honours, so they aren’t listed again even if their profile says Ghana.

Maintainer setup (once):

1. Repo → Settings → Actions → General → *Workflow permissions* → **Read and write**. If `main` is protected, allow
   the workflow to push (it commits `data/*.json` directly), or the commit step will fail.
2. If your repo isn’t `Boy-Offi9/devatlas`, set `VITE_SUBMIT_REPO=owner/repo` in your build environment
   (Vercel → Environment Variables) so the form links to the right place.
3. Run **Actions → ensure labels → Run workflow** once. GitHub only applies a label from an issue form if it already
   exists, and the submissions workflow only starts for issues labelled `add-me` / `update-me` / `remove-me` — so
   without this, the first submission issue would be silently ignored. (It also creates `added`, `removed`,
   `needs-review`, `rejected`, `duplicate`, `approved`.)

Safety: issue text is untrusted. It reaches `scripts/process-submission.mjs` only via environment variables,
is validated in `scripts/lib/submission.mjs`, and only validated values are written. The login/city rules are
shared by the Go indexer, the Node script and the web form through `scripts/submission-cases.json`, and a test
fails if the region list in the issue form, `data/regions.json` and the indexer ever drift apart.

## Icons and avatars

Icons are [lucide](https://lucide.dev) (tree-shaken — only the ones used ship) plus a
hand-included GitHub mark. People get a GitHub photo (loaded straight from the avatar CDN by numeric id when the dataset has
it, else via the login URL); until then, or if both
fail (or in the single-file build, which never requests remote images), a coloured
initials badge — the colour is derived from the login, so everyone keeps the same one
everywhere. The top three in any list get a ring.

## Phones and desktops

- Phones: the card is a bottom sheet — swipe ←/→ for next/previous, pull down to close;
  region chips are a sticky scroll strip; search is 16px so iOS doesn’t zoom on focus.
- Desktop: the card is a centred dialog; `←` `→` step through the list, `Esc` closes,
  `/` jumps to search, and hint text says “click” instead of “tap”.
- The card always fits the viewport with no horizontal overflow from 320–1920px (landscape
  phones included).

## The developer card

Tapping a row opens a card: followers, repos, rank and top-% in their region and in
Ghana, plus — when the dataset has them — stars, join year, top languages, company
and website. `←` / `→` step through the list you came from; `Esc` closes. Datasets
from older indexer versions simply show fewer tiles.

## Refresh the data

```sh
export GITHUB_TOKEN=ghp_...        # a token with no scopes is enough
# from the repo root — pass the manual/exclude paths explicitly (the defaults assume indexer/ as cwd)
go run ./indexer -top 12 -out data/gh.json -manual data/manual.json -exclude data/exclude.json
go run ./indexer -top 12 ... Tamale Wa            # or just some cities
go run ./indexer -top 12 ... -enrich=false        # skip stars/languages (1 fewer call per dev)
go test ./indexer
```

`-top 12` matches the shipped dataset's per-city depth (the default 5 produces a much smaller index).

Without a token GitHub allows ~60 calls/hour, so the indexer stops and **leaves the
existing file untouched** rather than write a partial one (it also refuses to write
fewer than `-min` developers). Profiles whose free-text location doesn’t read as
Ghana are dropped — GitHub’s location search is substring-based, so “Bole” or “Mim”
also match other countries. Add a city in `ghanaCities` in `indexer/main.go`.

## Deploy (Vercel)

Import the repo — `vercel.json` handles the rest (`npm run build` copies the dataset
into `public/` first). Add an `INDEXER_TOKEN` repo secret and
`refresh-data.yml` re-indexes every Monday, commits, and Vercel redeploys.

## Honest caveats

- Followers measure popularity, not skill; only public profiles with a location appear.
- The Ghana outline and region centres on the globe are hand-placed approximations.
- Land is Natural Earth 110m (`src/globe/land.ts`).

## License

MIT — see [LICENSE](LICENSE). The underlying profile data belongs to the individual
GitHub users; be decent about how you reuse it.
