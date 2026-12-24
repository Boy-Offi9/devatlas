# Security policy

devatlas is a static site: the dataset ships as a JSON file and every query runs in your browser.
There's no backend, no sign-in, and nothing to break into.

## What matters here

- **Submission pipeline safety** — issue text is attacker-controlled. It reaches the bot only through
  environment variables, is validated in `scripts/lib/submission.mjs`, and only validated values are
  ever written to `data/manual.json` / `data/exclude.json`. Anything that creates a new path from issue
  text to data files (or to shell) is a security bug — report it, don't PR it.
- **Profile data reuse** — the dataset is free to reuse under MIT; the underlying profile data belongs
  to the individual GitHub users. Automated bulk re-use of the JSON should respect GitHub's rate limits
  and their terms.
- **Opt-outs are honoured** — a Remove me issue is permanent. If you find a listed account that opted
  out (or that never consented to the location it shows), that's worth reporting too.

## Reporting

Open a **private security advisory** (Security tab → Report a vulnerability) or email the maintainer.
Please don't open a public issue for anything exploitable. You'll get a response within a few days.
