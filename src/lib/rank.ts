import type { Dataset, Dev } from "../types";

export const byRank = (a: Dev, b: Dev) => b.followers - a.followers || b.repos - a.repos;

export interface Ranking {
  all: Dev[];                        // everyone, best first
  byLogin: Map<string, Dev>;         // lower-cased login → dev
  rankAll: Map<string, number>;      // 1-based
  rankRegion: Map<string, number>;   // 1-based, within the dev's region
  regionSize: Map<string, number>;
}

export function buildRanking(ds: Dataset): Ranking {
  const all = ds.regions.flatMap((r) => r.devs).sort(byRank);
  const byLogin = new Map<string, Dev>();
  const rankAll = new Map<string, number>();
  all.forEach((d, i) => { byLogin.set(d.login.toLowerCase(), d); rankAll.set(d.login, i + 1); });
  const rankRegion = new Map<string, number>();
  const regionSize = new Map<string, number>();
  for (const r of ds.regions) {
    regionSize.set(r.name, r.devs.length);
    [...r.devs].sort(byRank).forEach((d, i) => rankRegion.set(d.login, i + 1));
  }
  return { all, byLogin, rankAll, rankRegion, regionSize };
}

/** "top N%" — rank 1 of 673 is top 1%, never "top 0%". */
export const topPercent = (rank: number, total: number) =>
  total <= 0 ? 100 : Math.min(100, Math.max(1, Math.ceil((rank / total) * 100)));
