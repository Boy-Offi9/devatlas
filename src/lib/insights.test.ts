import { describe, expect, it } from "vitest";
import { activity, concentration, coveragePct, fmtPct, joinedByYear, pctChange, regionInsight } from "./insights";
import { computeStats } from "./stats";
import { buildRanking } from "./rank";
import { fixture } from "../fixture";
import type { Dev } from "../types";

const ranking = buildRanking(fixture);
const stats = computeStats(fixture, ranking.all);

describe("national numbers", () => {
  it("percent change", () => {
    expect(pctChange(367218, 244370)).toBe(50);
    expect(pctChange(688524, 354249)).toBe(94);
    expect(pctChange(5, null)).toBeNull();
    expect(pctChange(5, 0)).toBeNull();
  });
  it("coverage and its formatting stay honest at tiny scale", () => {
    const c = coveragePct(673, 367218);
    expect(c).toBeCloseTo(0.183, 3);
    expect(fmtPct(c)).toBe("0.18%");
    expect(fmtPct(2.5)).toBe("2.5%");
    expect(fmtPct(26)).toBe("26%");
    expect(fmtPct(0)).toBe("0%");
    for (const [n, out] of [[40, "40%"], [10, "10%"], [30, "30%"], [100, "100%"], [50.4, "50%"], [1.04, "1%"], [9.96, "10%"], [0.004, "<0.01%"]] as const)
      expect(fmtPct(n)).toBe(out);                  // whole numbers ending in 0 were once mangled to "4%", "1%", "3%"
    expect(coveragePct(1, 0)).toBe(0);
  });
});

describe("concentration", () => {
  it("shares of regions and followers", () => {
    const c = concentration(stats, ranking.all)!;
    expect(c.topRegion?.name).toBe("Greater Accra");
    expect(c.topRegion!.share).toBeCloseTo(60, 5);            // 3 of 5 indexed devs
    expect(c.top3Share).toBe(100);                             // only two non-empty regions
    expect(c.top10FollowerShare).toBeCloseTo(100, 5);          // fewer than 10 devs → everyone
  });
});

describe("region insight", () => {
  it("summarises one region against the rest", () => {
    const r = regionInsight(fixture, ranking, "Bono East")!;
    expect(r).toMatchObject({ count: 2, followers: 310, avgFollowers: 155, rankByCount: 2, regions: 2 });
    expect(r.shareOfGhana).toBeCloseTo(40, 5);
    expect(r.rankByFollowers).toBe(2);                         // Greater Accra has 610
    expect(r.languages).toBeNull();                            // not enough language data
    expect(regionInsight(fixture, ranking, "Oti")).toBeNull();   // empty region
  });
});

describe("enrichment-dependent insights stay hidden until there is data", () => {
  const dev = (i: number, extra: Partial<Dev>): Dev => ({ ...ranking.all[0]!, login: `u${i}`, ...extra });
  it("activity", () => {
    expect(activity(ranking.all)).toBeNull();
    const now = Date.parse("2026-12-20");
    const many = Array.from({ length: 12 }, (_, i) => dev(i, { pushed: i < 9 ? "2026-12-01" : "2025-01-01" }));
    expect(activity(many, now)).toEqual({ active: 9, total: 12 });
  });
  it("join years fill gaps with zeros", () => {
    expect(joinedByYear(ranking.all)).toBeNull();
    const many = Array.from({ length: 10 }, (_, i) => dev(i, { joined: i < 6 ? "2019-05-01" : "2022-02-02" }));
    expect(joinedByYear(many)).toEqual([
      { year: 2019, count: 6 }, { year: 2020, count: 0 }, { year: 2021, count: 0 }, { year: 2022, count: 4 },
    ]);
  });
});
