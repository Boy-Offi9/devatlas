# Security

This is a static site — the dataset is a JSON file, queries run in your browser, there's no backend and nothing to log into.

The one real attack surface is the **submission bot**: issue text is attacker-controlled. It reaches the bot only through env vars, gets validated in `scripts/lib/submission.mjs`, and only validated values end up in `data/manual.json` / `data/exclude.json`. If you find a way around that — issue text reaching a data file, a shell, or anything else it shouldn't — that's a real security bug.

Found one? Use **Security → Report a vulnerability** (private) or email me. Don't put it in a public issue. I'll get back to you in a few days.

Also worth a report (not exploitable, just wrong): a listed account that opted out, or one showing a location they never consented to.
