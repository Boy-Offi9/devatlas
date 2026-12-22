import type { Dataset, Dev } from "../types";
import type { Ranking } from "./rank";
import type { Stats } from "./stats";

/** % change, rounded; null when there’s nothing to compare against */
export const pctChange = (now: number, prev: number | null | undefined) =>
  prev ? Math.round((now / prev - 1) * 100) : null;

/** what share of the national account count the index covers, as a percentage */
export const coveragePct = (indexed: number, accounts: number) => (accounts > 0 ? (indexed / accounts) * 100 : 0);

/** 40 → "40%", 2.5 → "2.5%", 0.183 → "0.18%"; never rounds a real, tiny share down to "0%" */
export function fmtPct(p: number): string {
  if (p > 0 && p < 0.01) return "<0.01%";
  const v = p >= 10 ? Math.round(p) : p >= 1 ? Math.round(p * 10) / 10 : Math.round(p * 100) / 100;
  return `${v}%`;                                  // Number → string already drops trailing zeros
}

// ---- concentration (works on any dataset) ----
export interface Concentration {
  topRegion: { name: string; share: number } | null;
  top3Share: number;           // % of indexed developers in the three biggest regions
  top10FollowerShare: number;  // % of all followers held by the ten most-followed developers
}
export function concentration(stats: Stats, all: Dev[]): Concentration | null {
  if (!stats.developers || !stats.followers) return null;
  const first = stats.perRegion[0];
  const top3 = stats.perRegion.slice(0, 3).reduce((n, r) => n + r.count, 0);
  const top10 = [...all].sort((a, b) => b.followers - a.followers).slice(0, 10).reduce((n, d) => n + d.followers, 0);
  return {
    topRegion: first ? { name: first.name, share: (first.count / stats.developers) * 100 } : null,
    top3Share: (top3 / stats.developers) * 100,
    top10FollowerShare: (top10 / stats.followers) * 100,
  };
}

// ---- per-region panel ----
export interface RegionInsight {
  name: string; count: number; shareOfGhana: number; followers: number; avgFollowers: number;
  rankByCount: number; rankByFollowers: number; regions: number;
  languages: { name: string; count: number }[] | null;
}
export function regionInsight(ds: Dataset, ranking: Ranking, name: string): RegionInsight | null {
  const live = ds.regions.filter((r) => r.devs.length > 0);
  const me = live.find((r) => r.name === name);
  if (!me) return null;
  const sum = (devs: Dev[]) => devs.reduce((n, d) => n + d.followers, 0);
  const followers = sum(me.devs);
  const langCount = new Map<string, number>(); let withLangs = 0;
  for (const d of me.devs) if (d.langs?.length) { withLangs++; for (const l of d.langs) langCount.set(l, (langCount.get(l) ?? 0) + 1); }
  return {
    name, count: me.devs.length, shareOfGhana: (me.devs.length / ranking.all.length) * 100,
    followers, avgFollowers: Math.round(followers / me.devs.length),
    rankByCount: live.filter((r) => r.devs.length > me.devs.length).length + 1,
    rankByFollowers: live.filter((r) => sum(r.devs) > followers).length + 1,
    regions: live.length,
    languages: withLangs < 5 ? null
      : [...langCount].map(([n, count]) => ({ name: n, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 3),
  };
}

// ---- optional: need indexer v0.4/0.5 data; null until enough developers carry it ----
const MIN = 10;
export function activity(all: Dev[], now = Date.now(), days = 90): { active: number; total: number } | null {
  const known = all.filter((d) => d.pushed);
  if (known.length < MIN) return null;
  const cutoff = now - days * 86_400_000;
  return { active: known.filter((d) => Date.parse(d.pushed!) >= cutoff).length, total: known.length };
}
export function joinedByYear(all: Dev[]): { year: number; count: number }[] | null {
  const years = all.map((d) => Number(d.joined?.slice(0, 4))).filter((y) => y >= 2008 && y <= 2100);
  if (years.length < MIN) return null;
  const m = new Map<number, number>();
  for (const y of years) m.set(y, (m.get(y) ?? 0) + 1);
  const lo = Math.min(...m.keys()), hi = Math.max(...m.keys());
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ year: lo + i, count: m.get(lo + i) ?? 0 }));
}
