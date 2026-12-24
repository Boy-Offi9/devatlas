// Pure logic for "add me / remove me" issues. No I/O except reading data/regions.json,
// so every rule is unit-tested (scripts/submission.test.mjs). The issue text is UNTRUSTED:
// it is parsed and validated here, and only validated values ever reach data files.
import { readFileSync } from "node:fs";

export const REGIONS = JSON.parse(readFileSync(new URL("../../data/regions.json", import.meta.url), "utf8"));

// GitHub can’t prefill a dropdown from a link, so the region arrives as free text. Be forgiving about
// case, hyphens, spacing and a trailing "Region" ("bono-east", "NORTHERN REGION", "NorthEast") but
// never guess: it must still equal exactly one of the 16 names once normalised.
const regionKey = (s) => String(s ?? "").toLowerCase().replace(/\bregion\b/g, " ").replace(/[^a-z]+/g, "");
export const matchRegion = (raw) => { const k = regionKey(raw); return k ? REGIONS.find((r) => regionKey(r) === k) : undefined; };

// GitHub usernames: alphanumerics and single hyphens, no leading/trailing hyphen, ≤39 chars.
const LOGIN_RE = /^[A-Za-z0-9](?:-?[A-Za-z0-9])*$/;
export const validLogin = (s) => s.length >= 1 && s.length <= 39 && LOGIN_RE.test(s);

/** "@octocat", "github.com/octocat/" or a profile URL → "octocat"; null if it isn't a username */
export function normalizeLogin(raw) {
  let s = String(raw ?? "").trim();
  const url = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)/i);
  if (url) s = url[1];
  else if (/^(?:https?:\/\/|[a-z0-9.-]+\.[a-z]{2,}\/)/i.test(s)) return null;   // some other site
  s = s.replace(/^@/, "");
  return validLogin(s) ? s : null;
}

/** letters, spaces and . , ' ’ - only; ≤60 chars; whitespace collapsed. null if unusable. */
export function cleanCity(raw) {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!s || [...s].length > 60) return null;
  return /^[\p{L} .,'’-]+$/u.test(s) ? s : null;
}

/** GitHub issue forms render as "### Label\n\nvalue" blocks. Keys are lower-cased labels. */
export function parseIssueForm(body) {
  const out = {};
  for (const part of String(body ?? "").replace(/\r\n/g, "\n").split(/^### +/m).slice(1)) {
    const nl = part.indexOf("\n");
    const label = (nl < 0 ? part : part.slice(0, nl)).trim().toLowerCase();
    const value = nl < 0 ? "" : part.slice(nl + 1).trim();
    out[label] = value === "_No response_" ? "" : value;
  }
  return out;
}

const checked = (v) => /\[[xX]\]/.test(v ?? "");
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const day = (now) => now.toISOString().slice(0, 10);

// "What may we show" toggles: followers/repos always ship (they're the ranking itself —
// the consent checkbox is required and covers them); everything else is opt-out per box.
// GitHub omits unticked boxes, so: section missing → all shown (back-compat);
// section present → only the ticked lines are shown.
export function showPrefs(body) {
  const all = { bio: true, langs: true, stars: true, joined: true, links: true };
  const parts = String(body ?? "").replace(/\r\n/g, "\n").split(/^### +/m);
  const section = parts.find((p) => /^(what may we show|what to show)/i.test(p));
  if (!section) return all;
  const ticked = (section.match(/^\s*- \[[xX]\] *(.+)$/gm) ?? []).join("\n").toLowerCase();
  const has = (k) => ticked.includes(k);
  return {
    bio: has("bio"),
    langs: has("language"),
    stars: has("star"),
    joined: has("joined") || has("year"),
    links: has("company") || has("website") || has("link"),
  };
}

/**
 * @param ghUser  the object from GET /users/{login}, or null if GitHub says 404
 * @param approved a maintainer put the `approved` label on the issue
 * @returns {{status: "added"|"updated"|"review"|"rejected", entry?: object, reasons: string[]}}
 */
export function evaluateAdd({ body, author, ghUser, approved = false, existing = [], issue = 0, now = new Date() }) {
  const f = parseIssueForm(body);
  const reasons = [];
  const login = normalizeLogin(f["github username"]);
  if (!login) reasons.push("The GitHub username doesn’t look valid. Use just the username, e.g. `octocat`.");
  const city = cleanCity(f["city or town"]);
  if (!city) reasons.push("Please give a city or town using letters only (up to 60 characters).");
  const region = matchRegion(f["region"]);
  if (!region) reasons.push("I didn’t recognise that region. Please use one of Ghana’s 16, e.g. `Bono East` (capitals and hyphens don’t matter).");
  if (!checked(f["consent"])) reasons.push("Please tick the box confirming you’re happy for your public GitHub profile to be shown.");
  if (login && (!ghUser || ghUser.type !== "User")) reasons.push(`There’s no personal GitHub account named \`${login}\`.`);
  if (reasons.length) return { status: "rejected", reasons };

  const verified = same(author, ghUser.login);
  if (!verified && !approved) {
    return { status: "review", reasons: [`Submitted for \`${ghUser.login}\` but opened by \`${author}\`. To keep people from being listed against their will, a maintainer needs to approve nominations.`] };
  }
  const entry = { login: ghUser.login, city, region, added: day(now), by: verified ? "self" : "maintainer", issue };
  const show = showPrefs(body);
  if (!show.bio || !show.langs || !show.stars || !show.joined || !show.links) entry.show = show;
  return { status: existing.some((e) => same(e.login, ghUser.login)) ? "updated" : "added", entry, reasons: [] };
}

/** insert or replace an entry, keeping the file sorted so diffs stay small */
export function mergeManual(existing, entry) {
  return [...existing.filter((e) => !same(e.login, entry.login)), entry]
    .sort((a, b) => a.login.toLowerCase().localeCompare(b.login.toLowerCase()));
}

/** "Remove me": only the account owner (or an approving maintainer) can opt an account out. */
export function evaluateRemove({ body, author, approved = false }) {
  const f = parseIssueForm(body);
  const login = normalizeLogin(f["github username"]);
  if (!login) return { status: "rejected", login: null, reasons: ["The GitHub username doesn’t look valid."] };
  if (!same(author, login) && !approved) {
    return { status: "review", login, reasons: [`Opened by \`${author}\` for \`${login}\`. Only the account owner can remove a profile; otherwise a maintainer must approve.`] };
  }
  return { status: "removed", login, reasons: [] };
}

export function applyRemoval(manual, exclude, login) {
  const nextManual = manual.filter((e) => !same(e.login, login));
  const key = login.toLowerCase();
  return { manual: nextManual, exclude: exclude.some((l) => l.toLowerCase() === key) ? exclude : [...exclude, key].sort() };
}
