import regions from "../../data/regions.json";

export const REGIONS: readonly string[] = regions;

/** where "Add me" / "Remove me" issues are opened — set VITE_SUBMIT_REPO=owner/repo to change */
export const SUBMIT_REPO: string = import.meta.env.VITE_SUBMIT_REPO || "Boy-Offi9/devatlas";

// Same rules as scripts/lib/submission.mjs and indexer/manual.go — all three run scripts/submission-cases.json.
const LOGIN_RE = /^[A-Za-z0-9](?:-?[A-Za-z0-9])*$/;
export const validLogin = (s: string) => s.length >= 1 && s.length <= 39 && LOGIN_RE.test(s);

/** "@octocat", "github.com/octocat/" or a profile URL → "octocat"; null if it isn't a username */
export function normalizeLogin(raw: string): string | null {
  let s = raw.trim();
  const url = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)/i);
  if (url?.[1]) s = url[1];
  else if (/^(?:https?:\/\/|[a-z0-9.-]+\.[a-z]{2,}\/)/i.test(s)) return null;
  s = s.replace(/^@/, "");
  return validLogin(s) ? s : null;
}

/** letters, spaces and . , ' ’ - only; ≤60 chars; whitespace collapsed */
export function cleanCity(raw: string): string | null {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s || [...s].length > 60) return null;
  return /^[\p{L} .,'’-]+$/u.test(s) ? s : null;
}

export interface Submission { username: string; city: string; region: string }

/** GitHub issue forms prefill from query parameters named after the field ids */
export function issueUrl(s: Submission, repo = SUBMIT_REPO): string {
  const q = new URLSearchParams({ template: "add-me.yml", title: `Add me: ${s.username}`, username: s.username, city: s.city, region: s.region, labels: "add-me" });
  return `https://github.com/${repo}/issues/new?${q}`;
}
export function removeUrl(username: string | null, repo = SUBMIT_REPO): string {
  const q = new URLSearchParams({ template: "remove-me.yml", title: `Remove me${username ? `: ${username}` : ""}`, ...(username ? { username } : {}), labels: "remove-me" });
  return `https://github.com/${repo}/issues/new?${q}`;
}

export type GhCheck =
  | { state: "ok"; login: string; name: string; id: number; followers: number }
  | { state: "missing" }
  | { state: "not-user" }
  | { state: "unknown" };   // offline, rate-limited… — don’t block the person, the bot re-checks anyway

/** Friendly pre-flight: does this account exist? (the workflow re-verifies; this is only for fast feedback) */
export async function checkGithubUser(login: string, signal?: AbortSignal): Promise<GhCheck> {
  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { signal, headers: { Accept: "application/vnd.github+json" } });
    if (res.status === 404) return { state: "missing" };
    if (!res.ok) return { state: "unknown" };
    const u = (await res.json()) as { type?: string; login?: string; name?: string | null; id?: number; followers?: number };
    if (u.type !== "User" || !u.login) return { state: "not-user" };
    return { state: "ok", login: u.login, name: u.name ?? "", id: u.id ?? 0, followers: u.followers ?? 0 };
  } catch { return { state: "unknown" }; }
}
