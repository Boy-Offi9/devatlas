import type { Dev } from "../types";

export interface Query { minFollowers: number; minRepos: number; words: string[] }

/** tokens: `followers>N` / `followers>=N`, same for `repos`; anything else is a word that must match somewhere.
 *  "ghana" is a no-op — the whole dataset is Ghana. */
export function parseQuery(raw: string): Query {
  const q: Query = { minFollowers: 0, minRepos: 0, words: [] };
  for (const tok of raw.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    const f = tok.match(/^followers?(>=?)(\d+)$/);
    const r = tok.match(/^repos?(>=?)(\d+)$/);
    // thresholds are inclusive minimums: ">N" is N+1, ">=N" is N
    if (f?.[2]) q.minFollowers = Number(f[2]) + (f[1] === ">" ? 1 : 0);
    else if (r?.[2]) q.minRepos = Number(r[2]) + (r[1] === ">" ? 1 : 0);
    else if (tok !== "ghana") q.words.push(tok);
  }
  return q;
}

export const isEmpty = (q: Query) => !q.minFollowers && !q.minRepos && q.words.length === 0;

export function matches(d: Dev, q: Query): boolean {
  if (d.followers < q.minFollowers || d.repos < q.minRepos) return false;
  if (q.words.length === 0) return true;
  const hay = [d.login, d.name, d.bio, d.city, d.region, d.location, d.company, ...(d.langs ?? [])]
    .join(" ").toLowerCase();
  return q.words.every((w) => hay.includes(w));
}
