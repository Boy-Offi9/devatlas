// Run by .github/workflows/submissions.yml for issues labelled `add-me` / `remove-me`.
// Reads the (untrusted) issue from environment variables, validates it, updates
// data/manual.json and data/exclude.json, and writes result.md + step outputs.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { applyRemoval, evaluateAdd, evaluateRemove, mergeManual, normalizeLogin, parseIssueForm } from "./lib/submission.mjs";

const env = (k, d = "") => process.env[k] ?? d;
const readJSON = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback);
const writeJSON = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const out = (k, v) => env("GITHUB_OUTPUT") && appendFileSync(env("GITHUB_OUTPUT"), `${k}=${v}\n`);

const body = env("ISSUE_BODY"), author = env("ISSUE_AUTHOR"), issue = Number(env("ISSUE_NUMBER", "0"));
const labels = JSON.parse(env("ISSUE_LABELS", "[]"));
const approved = labels.includes("approved");
const removing = labels.includes("remove-me");

async function ghUser(login) {
  const res = await fetch(`${env("GITHUB_API", "https://api.github.com")}/users/${encodeURIComponent(login)}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "devatlas-submissions", ...(env("GITHUB_TOKEN") ? { Authorization: `Bearer ${env("GITHUB_TOKEN")}` } : {}) },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub API ${res.status} — not changing anything`);
  return res.json();
}

// one extra call: their repos → stars total + top languages, so the card ships
// with the same "small info" as everyone else until the next full sweep
async function ghRepos(login) {
  try {
    const res = await fetch(`${env("GITHUB_API", "https://api.github.com")}/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "devatlas-submissions", ...(env("GITHUB_TOKEN") ? { Authorization: `Bearer ${env("GITHUB_TOKEN")}` } : {}) },
    });
    if (!res.ok) return null;
    const repos = await res.json();
    if (!Array.isArray(repos)) return null;
    const stars = repos.reduce((s, r) => s + (r.stargazers_count ?? 0), 0);
    const langs = new Map();
    for (const r of repos) if (r.language) langs.set(r.language, (langs.get(r.language) ?? 0) + 1);
    return { stars, langs: [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l]) => l) };
  } catch { return null; }   // enrichment is best-effort: never block a submission on it
}

const MANUAL = "data/manual.json", EXCLUDE = "data/exclude.json";
let manual = readJSON(MANUAL, []), exclude = readJSON(EXCLUDE, []);
let status, label, close = false, changed = false, login = "", text = "";
const bullets = (r) => r.map((x) => `- ${x}`).join("\n");

if (removing) {
  const r = evaluateRemove({ body, author, approved });
  status = r.status; login = r.login ?? "";
  if (status === "removed") {
    ({ manual, exclude } = applyRemoval(manual, exclude, r.login));
    writeJSON(MANUAL, manual); writeJSON(EXCLUDE, exclude);
    changed = true; close = true; label = "removed";
    text = `Done — \`${r.login}\` is removed and won’t be listed again, even if your profile mentions Ghana. It disappears from the site on the next deploy. If you ever change your mind, open an “Add me” issue.`;
  } else if (status === "review") {
    label = "needs-review"; text = `${bullets(r.reasons)}\n\nA maintainer will take a look.`;
  } else { label = "rejected"; text = `I couldn’t process this:\n\n${bullets(r.reasons)}\n\nEdit the issue to fix it and I’ll try again automatically.`; }
} else {
  const candidate = normalizeLogin(parseIssueForm(body)["github username"]);
  const user = candidate ? await ghUser(candidate) : null;
  const r = evaluateAdd({ body, author, ghUser: user, approved, existing: manual, issue });
  status = r.status; login = r.entry?.login ?? candidate ?? "";
  if (r.entry) {
    // keep the shipped copy useful until the next full sweep: store what the
    // validation call already fetched so sync-data.mjs can ship real numbers —
    // bio/company/blog/joined plus stars + top languages so the card isn't thin
    if (user) {
      r.entry.name = user.name ?? r.entry.login;
      r.entry.followers = user.followers ?? 0; r.entry.repos = user.public_repos ?? 0; r.entry.id = user.id;
      const show = r.entry.show ?? { bio: true, langs: true, stars: true, joined: true, links: true };
      if (show.bio && user.bio) r.entry.bio = String(user.bio).slice(0, 300);
      if (show.links && user.company) r.entry.company = String(user.company).slice(0, 100);
      if (show.links && user.blog) r.entry.blog = String(user.blog).slice(0, 200);
      if (show.joined && user.created_at) r.entry.joined = String(user.created_at).slice(0, 10);
      if (show.langs || show.stars) {
        const repos = await ghRepos(login);
        if (repos) {
          if (show.stars) r.entry.stars = repos.stars;
          if (show.langs && repos.langs.length) r.entry.langs = repos.langs;
        }
      }
    }
    manual = mergeManual(manual, r.entry);
    writeJSON(MANUAL, manual);
    changed = true; close = true; label = "added";
    text = `Thanks @${r.entry.login}! You’re ${status === "updated" ? "updated" : "on the list"} as **${r.entry.city}, ${r.entry.region}**.\n\nIt goes live on the next deploy (usually a few minutes), and the weekly refresh keeps your followers/repos current. Your profile is shown as “self-added location”.\n\nTo change this, open another “Add me” issue. To leave, open “Remove me”.`;
  } else if (status === "review") {
    label = "needs-review"; text = `${bullets(r.reasons)}\n\nA maintainer can add the \`approved\` label to proceed.`;
  } else { label = "rejected"; text = `I couldn’t add this yet:\n\n${bullets(r.reasons)}\n\nEdit the issue to fix it and I’ll try again automatically.`; }
}

writeFileSync("result.md", text + "\n");
out("status", status); out("label", label); out("login", login);
out("close", String(close)); out("changed", String(changed));
console.log(`${removing ? "remove" : "add"} #${issue} by ${author}: ${status}${login ? ` (${login})` : ""}`);
