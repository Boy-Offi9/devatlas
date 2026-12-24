// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyManualToDataset } from "./lib/dataset-merge.mjs";

const dev = (login, city, region, extra = {}) => ({ login, name: login, bio: "", city, region, followers: 10, repos: 2, url: `https://github.com/${login}`, ...extra });
const block = (name, devs) => ({ name, count: devs.length, devs });
const dataset = () => ({
  regions: [
    block("Greater Accra", [dev("Ama", "Accra", "Greater Accra"), dev("Kojo", "Tema", "Greater Accra")]),
    block("Northern", []),
    block("Ashanti", [dev("kofi", "Kumasi", "Ashanti")]),
  ],
});
const find = (gh, login) => gh.regions.flatMap((r) => r.devs.map((d) => [r.name, d])).find(([, d]) => d.login.toLowerCase() === login.toLowerCase());

describe("applyManualToDataset", () => {
  it("moves someone found by location to the region they chose, keeping their data (case-insensitive)", () => {
    const gh = dataset();
    expect(applyManualToDataset(gh, [{ login: "ama", city: "Tamale", region: "Northern" }])).toBe(1);
    const [region, d] = find(gh, "ama");
    expect(region).toBe("Northern");
    expect(d).toMatchObject({ login: "Ama", city: "Tamale", region: "Northern", followers: 10, manual: true });
    expect(gh.regions.map((r) => [r.name, r.count, r.devs.length])).toEqual([["Greater Accra", 1, 1], ["Northern", 1, 1], ["Ashanti", 1, 1]]);
  });

  it("applies a new town when the region is unchanged (this case used to be ignored)", () => {
    const gh = dataset();
    expect(applyManualToDataset(gh, [{ login: "KOJO", city: "Kasoa", region: "Greater Accra" }])).toBe(1);
    expect(find(gh, "kojo")[1]).toMatchObject({ city: "Kasoa", manual: true });
  });

  it("leaves people alone when they’re already exactly as requested", () => {
    const gh = dataset();
    expect(applyManualToDataset(gh, [{ login: "kofi", city: "Kumasi", region: "Ashanti" }])).toBe(0);
    expect(find(gh, "kofi")[1].manual).toBeUndefined();
  });

  it("adds a stand-in with the numbers the workflow fetched for someone not swept yet", () => {
    const gh = dataset();
    applyManualToDataset(gh, [{ login: "newbie", city: "Wa", region: "Northern", name: "New Bie", followers: 3, repos: 2, id: 99 }]);
    expect(find(gh, "newbie")).toEqual(["Northern", { login: "newbie", name: "New Bie", bio: "", city: "Wa", region: "Northern", followers: 3, repos: 2, id: 99, url: "https://github.com/newbie", manual: true }]);
  });

  it("ships the enriched fields the bot collected (bio, langs, stars, joined, company, blog)", () => {
    const gh = dataset();
    applyManualToDataset(gh, [{ login: "rich", city: "Tamale", region: "Northern", name: "Rich", followers: 40, repos: 12, id: 7,
      bio: "Focus • Build • Level Up", langs: ["TypeScript", "Go"], stars: 128, joined: "2025-01-04",
      company: "@acme", blog: "https://rich.example", manual: true }]);
    const d = find(gh, "rich")[1];
    expect(d.bio).toBe("Focus • Build • Level Up");
    expect(d.langs).toEqual(["TypeScript", "Go"]);
    expect(d.stars).toBe(128);
    expect(d.joined).toBe("2025-01-04");
    expect(d.company).toBe("@acme");
    expect(d.blog).toBe("https://rich.example");
    // and the same entry twice stays idempotent
    const again = JSON.parse(JSON.stringify(gh));
    expect(applyManualToDataset(again, [{ login: "rich", city: "Tamale", region: "Northern" }])).toBe(0);
  });

  it("tolerates missing numbers and a non-integer id", () => {
    const gh = dataset();
    applyManualToDataset(gh, [{ login: "bare", city: "Ho", region: "Northern", id: "12; DROP" }]);
    const d = find(gh, "bare")[1];
    expect(d).toMatchObject({ followers: 0, repos: 0, name: "bare" });
    expect("id" in d).toBe(false);
  });

  it("ignores unknown regions and anything malformed", () => {
    const gh = dataset(), before = JSON.stringify(gh);
    const junk = [null, 5, {}, { login: "x", city: "Accra", region: "Narnia" }, { login: "../../etc", city: "Accra", region: "Northern" },
      { login: "a".repeat(40), city: "Accra", region: "Northern" }, { login: "ok", city: "", region: "Northern" }, { login: 7, city: "Accra", region: "Northern" }];
    expect(applyManualToDataset(gh, junk)).toBe(0);
    expect(JSON.stringify(gh)).toBe(before);
    expect(applyManualToDataset(gh, "not an array")).toBe(0);
  });

  it("is idempotent when re-applied to a fresh copy", () => {
    const manual = [{ login: "ama", city: "Tamale", region: "Northern" }, { login: "kojo", city: "Kasoa", region: "Greater Accra" }, { login: "z", city: "Wa", region: "Northern" }];
    const a = dataset(); applyManualToDataset(a, manual);
    const b = JSON.parse(JSON.stringify(a)); expect(applyManualToDataset(b, manual)).toBe(0);
    expect(b).toEqual(a);
  });
});

it("honours show prefs: unticked extras are stripped, followers/repos never are", () => {
    const gh = dataset();
    applyManualToDataset(gh, [{ login: "shy", city: "Tamale", region: "Northern", name: "Shy", followers: 9, repos: 3, id: 5,
      bio: "secretive", langs: ["Rust"], stars: 50, joined: "2020-02-02", company: "@acme", blog: "https://x.example",
      show: { bio: false, langs: false, stars: true, joined: false, links: false } }]);
    const d = find(gh, "shy")[1];
    expect("bio" in d).toBe(false);
    expect("langs" in d).toBe(false);
    expect(d.stars).toBe(50);
    expect("joined" in d).toBe(false);
    expect("company" in d).toBe(false);
    expect(d.followers).toBe(9);   // never stripped
    expect(d.repos).toBe(3);
  });

  it("strips extras from an already-swept dev whose prefs arrive later", () => {
    const gh = dataset();
    applyManualToDataset(gh, [{ login: "kofi", city: "Kumasi", region: "Ashanti", show: { bio: false, langs: true, stars: true, joined: true, links: false } }]);
    const d = find(gh, "kofi")[1];
    expect("bio" in d).toBe(false);
    expect("company" in d).toBe(false);
    expect(d.followers).toBe(10);  // untouched
  });
