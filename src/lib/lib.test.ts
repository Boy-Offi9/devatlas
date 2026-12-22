import { describe, expect, it } from "vitest";
import { isEmpty, matches, parseQuery } from "./query";
import { buildRanking, topPercent } from "./rank";
import { devHash, parseHash, regionHash, slug } from "./route";
import { fixture } from "../fixture";

describe("query", () => {
  it("parses filters and ignores the ghana keyword", () => {
    expect(parseQuery("Ghana followers>100 repos>=5 accra")).toEqual({ minFollowers: 101, minRepos: 5, words: ["accra"] });
    expect(isEmpty(parseQuery("  ghana "))).toBe(true);
  });
  it("requires every word and respects thresholds", () => {
    const ama = fixture.regions[0]!.devs[0]!;
    expect(matches(ama, parseQuery("accra go"))).toBe(true);      // city + language
    expect(matches(ama, parseQuery("accra rust"))).toBe(false);
    expect(matches(ama, parseQuery("followers>500"))).toBe(false);   // strict
    expect(matches(ama, parseQuery("followers>=500"))).toBe(true);   // inclusive
    expect(matches(ama, parseQuery("followers>=500 repos>40"))).toBe(false);
  });
});

describe("ranking", () => {
  const r = buildRanking(fixture);
  it("ranks overall and within a region", () => {
    expect(r.all.map((x) => x.login)).toEqual(["ama", "yaw", "kojo", "esi", "abena"]);
    expect(r.rankAll.get("yaw")).toBe(2);
    expect(r.rankRegion.get("kojo")).toBe(2);
    expect(r.regionSize.get("Bono East")).toBe(2);
    expect(r.byLogin.get("ama")?.followers).toBe(500);
  });
  it("never reports top 0%", () => {
    expect(topPercent(1, 673)).toBe(1);
    expect(topPercent(673, 673)).toBe(100);
    expect(topPercent(1, 0)).toBe(100);
  });
});

describe("routes", () => {
  const names = fixture.regions.map((x) => x.name);
  it("round-trips ASCII slugs", () => {
    expect(slug("Bono East")).toBe("bono-east");
    expect(regionHash("Greater Accra")).toBe("#greater-accra");
    expect(parseHash("#bono-east", names)).toEqual({ kind: "region", name: "Bono East" });
    expect(parseHash(devHash("Ama"), names)).toEqual({ kind: "dev", login: "ama" });
    expect(parseHash("", names)).toEqual({ kind: "all" });
    expect(parseHash("#method", names)).toEqual({ kind: "page", name: "method" });
    expect(parseHash("#nonsense", names)).toBeNull();
  });
});

import { computeStats } from "./stats";
describe("stats", () => {
  const all = buildRanking(fixture).all;
  it("summarises the dataset", () => {
    const s = computeStats(fixture, all);
    expect(s.developers).toBe(5);
    expect(s.regions).toBe(2);                       // Oti is empty, so it doesn’t count
    expect(s.followers).toBe(920);
    expect(s.established).toBe(2);                   // 500 and 300 followers
    expect(s.perRegion[0]).toEqual({ name: "Greater Accra", count: 3 });
  });
  it("only reports languages once enough devs have them", () => {
    expect(computeStats(fixture, all).languages).toBeNull();
    const many = Array.from({ length: 12 }, (_, i) => ({ ...all[0]!, login: `u${i}`, langs: i < 8 ? ["Go"] : ["Rust"] }));
    const s = computeStats(fixture, many);
    expect(s.languages?.[0]).toEqual({ name: "Go", count: 8 });
  });
});

import { badgesFor } from "./badges";
import { hueOf, initialsOf } from "../components/Avatar";
describe("badges", () => {
  const r = buildRanking(fixture);
  const by = (l: string) => r.byLogin.get(l)!;
  it("awards only what the numbers support", () => {
    expect(badgesFor(by("ama"), r).map((b) => b.label)).toEqual(["#1 in Ghana", "100+ followers", "100+ stars"]);
    expect(badgesFor(by("esi"), r).map((b) => b.label)).toEqual(["Top 10 in Ghana"]);
    expect(badgesFor({ ...by("ama"), followers: 1, repos: 1, stars: 0 }, buildRanking({ ...fixture, regions: [{ name: "X", count: 1, devs: [{ ...by("ama"), followers: 1, repos: 1, stars: 0, region: "X" }] }] }), 4).map((b) => b.key)).toEqual(["ghana1"]);
  });
  it("caps the number of badges", () => {
    expect(badgesFor({ ...by("ama"), repos: 500 }, r, 2)).toHaveLength(2);
  });
});
describe("avatar helpers", () => {
  it("hue is stable, case-insensitive and in range", () => {
    expect(hueOf("Ama")).toBe(hueOf("ama"));
    expect(hueOf("kojo")).not.toBe(hueOf("esi"));
    for (const l of ["a", "zzzz", "x-y_z"]) expect(hueOf(l)).toBeGreaterThanOrEqual(0), expect(hueOf(l)).toBeLessThan(360);
  });
  it("initials come from the name, falling back to the login", () => {
    expect(initialsOf({ name: "Bright Kobe Orton", login: "ortonb110" })).toBe("BK");
    expect(initialsOf({ name: "", login: "hassan-codes" })).toBe("HC");
    expect(initialsOf({ name: "", login: "madonna" })).toBe("MA");
  });
});

import { avatarSources } from "./avatar";
describe("avatar sources", () => {
  it("prefers the id-based CDN url and falls back to the login redirect", () => {
    expect(avatarSources({ login: "octocat", id: 583231 }, 88)).toEqual([
      "https://avatars.githubusercontent.com/u/583231?v=4&s=88",
      "https://github.com/octocat.png?size=88",
    ]);
    expect(avatarSources({ login: "old data" }, 88)).toEqual(["https://github.com/old%20data.png?size=88"]);
  });
});

import cases from "../../scripts/submission-cases.json";
import { cleanCity, issueUrl, normalizeLogin, removeUrl, validLogin, REGIONS } from "./submit";
describe("submission helpers (same vectors as the Go and Node validators)", () => {
  it("normalizeLogin", () => { for (const c of cases.normalizeLogin) expect(normalizeLogin(c.in), JSON.stringify(c.in)).toBe(c.out); });
  it("plain logins", () => {
    for (const l of cases.plainLoginValid) expect(validLogin(l), l).toBe(true);
    for (const l of cases.plainLoginInvalid) expect(validLogin(l), l).toBe(false);
  });
  it("says “#1 in <region>” for a region’s top developer and “Top 3” for 2nd/3rd", () => {
    const dev = (login: string, followers: number, region: string) => ({ login, name: login, bio: "", city: "c", region, followers, repos: 1, url: `https://github.com/${login}` });
    const big = Array.from({ length: 60 }, (_, i) => dev(`big${i}`, 10_000 - i, "Big"));     // 60 devs who outrank everyone in "Small"
    const ds = { country: "Ghana", updated: "2026-12-22T00:00:00Z", regions: [
      { name: "Big", count: 60, devs: big },
      { name: "Small", count: 3, devs: [dev("first", 30, "Small"), dev("second", 20, "Small"), dev("third", 10, "Small")] },
    ] };
    const rk = buildRanking(ds);
    expect(badgesFor(rk.byLogin.get("first")!, rk).map((b) => b.label)).toEqual(["#1 in Small"]);
    expect(badgesFor(rk.byLogin.get("second")!, rk).map((b) => b.label)).toEqual(["Top 3 in Small"]);
    expect(badgesFor(rk.byLogin.get("third")!, rk).map((b) => b.label)).toEqual(["Top 3 in Small"]);
  });
  it("cleanCity", () => { for (const c of cases.cleanCity) expect(cleanCity(c.in), JSON.stringify(c.in)).toBe(c.out); });
  it("builds a prefilled issue link GitHub’s form understands", () => {
    const u = new URL(issueUrl({ username: "ama", city: "Techiman", region: "Bono East" }, "me/repo"));
    expect(u.origin + u.pathname).toBe("https://github.com/me/repo/issues/new");
    expect(Object.fromEntries(u.searchParams)).toEqual({ template: "add-me.yml", title: "Add me: ama", username: "ama", city: "Techiman", region: "Bono East", labels: "add-me" });
    expect(new URL(removeUrl("ama", "me/repo")).searchParams.get("labels")).toBe("remove-me");
    expect(new URL(removeUrl(null, "me/repo")).searchParams.has("username")).toBe(false);
  });
  it("route #add-me", () => { expect(parseHash("#add-me", [])).toEqual({ kind: "add" }); expect(REGIONS).toHaveLength(16); });
});
