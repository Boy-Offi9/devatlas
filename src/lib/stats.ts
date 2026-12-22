import type { Dataset, Dev } from "../types";

export interface Stats {
  developers: number;
  regions: number;
  followers: number;
  /** developers with at least ESTABLISHED followers */
  established: number;
  perRegion: { name: string; count: number }[];   // biggest first
  /** null until enough devs carry language data (older datasets have none) */
  languages: { name: string; count: number }[] | null;
}

const MIN_DEVS_WITH_LANGS = 10;
export const ESTABLISHED = 100;

export function computeStats(ds: Dataset, all: Dev[]): Stats {

  const counts = new Map<string, number>();
  let withLangs = 0;
  for (const d of all) {
    if (!d.langs?.length) continue;
    withLangs++;
    for (const l of d.langs) counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  const languages = withLangs < MIN_DEVS_WITH_LANGS ? null
    : [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8);

  return {
    developers: all.length,
    regions: ds.regions.filter((r) => r.devs.length > 0).length,
    followers: all.reduce((n, d) => n + d.followers, 0),
    established: all.filter((d) => d.followers >= ESTABLISHED).length,
    perRegion: ds.regions.filter((r) => r.devs.length > 0).map((r) => ({ name: r.name, count: r.devs.length }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    languages,
  };
}
