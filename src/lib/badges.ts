import type { Dev } from "../types";
import type { Ranking } from "./rank";

export type BadgeIcon = "trophy" | "medal" | "users" | "repo" | "star";
export interface Badge { key: string; label: string; icon: BadgeIcon }

/** Only facts the dataset can back up — each badge is a plain threshold or rank. */
export function badgesFor(dev: Dev, ranking: Ranking, max = 4): Badge[] {
  const all = ranking.rankAll.get(dev.login) ?? 0;
  const reg = ranking.rankRegion.get(dev.login) ?? 0;
  const out: Badge[] = [];
  if (all === 1) out.push({ key: "ghana1", label: "#1 in Ghana", icon: "trophy" });
  else if (all > 0 && all <= 10) out.push({ key: "ghana10", label: "Top 10 in Ghana", icon: "trophy" });
  else if (all > 0 && all <= 50) out.push({ key: "ghana50", label: "Top 50 in Ghana", icon: "medal" });
  if (reg > 0 && reg <= 3 && !(all > 0 && all <= 10)) {
    out.push({ key: reg === 1 ? "region1" : "region3", label: reg === 1 ? `#1 in ${dev.region}` : `Top 3 in ${dev.region}`, icon: "medal" });
  }
  if (dev.followers >= 100) out.push({ key: "f100", label: "100+ followers", icon: "users" });
  if (dev.repos >= 100) out.push({ key: "r100", label: "100+ repos", icon: "repo" });
  if ((dev.stars ?? 0) >= 100) out.push({ key: "s100", label: "100+ stars", icon: "star" });
  return out.slice(0, max);
}
