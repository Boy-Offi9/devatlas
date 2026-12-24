// @vitest-environment node
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { REGIONS, matchRegion, applyRemoval, cleanCity, evaluateAdd, evaluateRemove, mergeManual, normalizeLogin, parseIssueForm, validLogin, showPrefs } from "./lib/submission.mjs";

const run = promisify(execFile);
const cases = JSON.parse(readFileSync(new URL("./submission-cases.json", import.meta.url), "utf8"));
const NOW = new Date("2026-12-21T10:00:00Z");

const form = (o = {}) => `### GitHub username\n\n${o.username ?? "ama"}\n\n### City or town\n\n${o.city ?? "Techiman"}\n\n### Region\n\n${o.region ?? "Bono East"}\n\n### Consent\n\n- [${o.consent === false ? " " : "x"}] I’m happy for my public GitHub profile to be shown`;
const user = (login = "Ama", type = "User") => ({ login, type });

describe("shared validation vectors (the Go and TypeScript validators run the same file)", () => {
  it("normalizeLogin", () => { for (const c of cases.normalizeLogin) expect(normalizeLogin(c.in), JSON.stringify(c.in)).toBe(c.out); });
  it("plain logins", () => {
    for (const l of cases.plainLoginValid) expect(validLogin(l), l).toBe(true);
    for (const l of cases.plainLoginInvalid) expect(validLogin(l), l).toBe(false);
  });
  it("cleanCity", () => { for (const c of cases.cleanCity) expect(cleanCity(c.in), JSON.stringify(c.in)).toBe(c.out); });
});

describe("issue form parsing", () => {
  it("reads GitHub’s rendered form, including CRLF and empty answers", () => {
    const f = parseIssueForm(form().replace(/\n/g, "\r\n") + "\n\n### Notes\n\n_No response_");
    expect(f["github username"]).toBe("ama"); expect(f["region"]).toBe("Bono East"); expect(f["notes"]).toBe("");
    expect(f["consent"]).toContain("[x]");
  });
  it("tolerates garbage", () => { expect(parseIssueForm(undefined)).toEqual({}); expect(parseIssueForm("just text")).toEqual({}); });
});

describe("evaluateAdd", () => {
  const base = { author: "Ama", ghUser: user(), now: NOW, issue: 12 };
  it("lists the account owner straight away", () => {
    const r = evaluateAdd({ ...base, body: form() });
    expect(r.status).toBe("added");
    expect(r.entry).toEqual({ login: "Ama", city: "Techiman", region: "Bono East", added: "2026-12-21", by: "self", issue: 12 });
  });
  it("is case-insensitive about who the author is", () => { expect(evaluateAdd({ ...base, author: "AMA", body: form() }).status).toBe("added"); });
  it("holds nominations of someone else for a maintainer", () => {
    const r = evaluateAdd({ ...base, author: "mallory", body: form() });
    expect(r.status).toBe("review"); expect(r.entry).toBeUndefined();
  });
  it("…and lists them once a maintainer approves", () => {
    const r = evaluateAdd({ ...base, author: "maintainer", approved: true, body: form() });
    expect(r.status).toBe("added"); expect(r.entry.by).toBe("maintainer");
  });
  it("updates an existing entry instead of duplicating it", () => {
    const r = evaluateAdd({ ...base, body: form({ city: "Kintampo" }), existing: [{ login: "ama", city: "Accra", region: "Greater Accra" }] });
    expect(r.status).toBe("updated"); expect(r.entry.city).toBe("Kintampo");
  });
  it.each([
    ["missing consent", form({ consent: false }), user()],
    ["unknown region", form({ region: "Narnia" }), user()],
    ["bad city", form({ city: "<script>alert(1)</script>" }), user()],
    ["bad username", form({ username: "not a user!" }), user()],
    ["no such account", form(), null],
    ["an organization", form(), user("Ama", "Organization")],
  ])("rejects %s", (_n, body, ghUser) => {
    const r = evaluateAdd({ ...base, body, ghUser });
    expect(r.status).toBe("rejected"); expect(r.reasons.length).toBeGreaterThan(0); expect(r.entry).toBeUndefined();
  });
  it("never lets approval bypass validation", () => {
    expect(evaluateAdd({ ...base, approved: true, author: "maintainer", body: form({ region: "Narnia" }) }).status).toBe("rejected");
  });
});

describe("merge and removal", () => {
  it("keeps the file sorted and replaces by login", () => {
    const a = { login: "zed", city: "Wa", region: "Upper West" }, b = { login: "Amy", city: "Ho", region: "Volta" };
    expect(mergeManual([a], b).map((e) => e.login)).toEqual(["Amy", "zed"]);
    expect(mergeManual([a, b], { ...a, city: "Wa town" }).find((e) => e.login === "zed").city).toBe("Wa town");
  });
  it("only the owner (or an approving maintainer) can remove", () => {
    const body = "### GitHub username\n\nAma";
    expect(evaluateRemove({ body, author: "ama" }).status).toBe("removed");
    expect(evaluateRemove({ body, author: "mallory" }).status).toBe("review");
    expect(evaluateRemove({ body, author: "maintainer", approved: true }).status).toBe("removed");
    expect(evaluateRemove({ body: "### GitHub username\n\n!!", author: "x" }).status).toBe("rejected");
  });
  it("removal drops the manual entry and records a lower-cased opt-out once", () => {
    const r = applyRemoval([{ login: "Ama" }, { login: "kojo" }], [], "AMA");
    expect(r).toEqual({ manual: [{ login: "kojo" }], exclude: ["ama"] });
    expect(applyRemoval(r.manual, r.exclude, "ama").exclude).toEqual(["ama"]);
  });
});

describe("the issue form can’t drift from the region list", () => {
  it("add-me.yml takes the region as prefillable text, and the workflow still validates against data/regions.json", () => {
    const yml = readFileSync(new URL("../.github/ISSUE_TEMPLATE/add-me.yml", import.meta.url), "utf8");
    // region must be an input (not a dropdown): GitHub only prefills text fields
    // from the in-app form's query params, and the region is auto-picked from the city
    const block = yml.match(/- type: input\n\s+id: region[\s\S]*?(?=- type:)/);
    expect(block).toBeTruthy();
    expect(block[0]).toContain("16 regions");
    expect(REGIONS).toHaveLength(16);
    expect(yml).toContain("labels: [\"add-me\"]");
  });
});

// --- the real script, against a fake GitHub on localhost -------------------------------------------
describe("scripts/process-submission.mjs end to end", () => {
  let server, port;
  beforeAll(async () => {
    server = createServer((req, res) => {
      const login = decodeURIComponent(req.url.split("/users/")[1] ?? "").toLowerCase();
      const known = { ama: user("Ama"), acme: user("Acme", "Organization") };
      res.setHeader("content-type", "application/json");
      if (known[login]) res.end(JSON.stringify(known[login])); else { res.statusCode = 404; res.end("{}"); }
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    port = server.address().port;
  });
  afterAll(() => server.close());

  const script = resolve("scripts/process-submission.mjs");
  async function go({ body, author = "Ama", labels = ["add-me"], manual, exclude }) {
    const cwd = mkdtempSync(join(tmpdir(), "sub-")); mkdirSync(join(cwd, "data"));
    if (manual) writeFileSync(join(cwd, "data/manual.json"), JSON.stringify(manual));
    if (exclude) writeFileSync(join(cwd, "data/exclude.json"), JSON.stringify(exclude));
    const outFile = join(cwd, "gh-output");
    await run(process.execPath, [script], { cwd, env: { ...process.env, ISSUE_BODY: body, ISSUE_AUTHOR: author, ISSUE_NUMBER: "5", ISSUE_LABELS: JSON.stringify(labels), GITHUB_API: `http://127.0.0.1:${port}`, GITHUB_OUTPUT: outFile } });
    const outputs = Object.fromEntries(readFileSync(outFile, "utf8").trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)));
    const read = (f) => (existsSync(join(cwd, f)) ? JSON.parse(readFileSync(join(cwd, f), "utf8")) : null);
    return { outputs, manual: read("data/manual.json"), exclude: read("data/exclude.json"), result: readFileSync(join(cwd, "result.md"), "utf8") };
  }

  it("adds the owner, writes the file, and replies", async () => {
    const r = await go({ body: form() });
    expect(r.outputs).toMatchObject({ status: "added", label: "added", login: "Ama", close: "true", changed: "true" });
    expect(r.manual).toEqual([expect.objectContaining({ login: "Ama", city: "Techiman", region: "Bono East", by: "self", issue: 5 })]);
    expect(r.result).toContain("Techiman, Bono East");
  });
  it("holds a nomination and changes nothing", async () => {
    const r = await go({ body: form(), author: "mallory" });
    expect(r.outputs).toMatchObject({ status: "review", label: "needs-review", changed: "false", close: "false" });
    expect(r.manual).toBeNull();
  });
  it("accepts a maintainer-approved nomination", async () => {
    const r = await go({ body: form(), author: "maintainer", labels: ["add-me", "approved"] });
    expect(r.outputs.status).toBe("added"); expect(r.manual[0].by).toBe("maintainer");
  });
  it("rejects organizations and unknown accounts", async () => {
    expect((await go({ body: form({ username: "acme" }), author: "acme" })).outputs.status).toBe("rejected");
    expect((await go({ body: form({ username: "ghost" }), author: "ghost" })).outputs.status).toBe("rejected");
  });
  it("opt-out removes the entry and blocks the sweep", async () => {
    const r = await go({ body: "### GitHub username\n\nama", labels: ["remove-me"], manual: [{ login: "Ama", city: "Techiman", region: "Bono East" }] });
    expect(r.outputs).toMatchObject({ status: "removed", label: "removed", changed: "true" });
    expect(r.manual).toEqual([]); expect(r.exclude).toEqual(["ama"]);
  });
  it("won’t let someone opt out another person", async () => {
    const r = await go({ body: "### GitHub username\n\nama", labels: ["remove-me"], author: "mallory" });
    expect(r.outputs).toMatchObject({ status: "review", changed: "false" }); expect(r.exclude).toBeNull();
  });
});

describe("region matching is forgiving but never guesses", () => {
  it.each([["bono east", "Bono East"], ["BONO-EAST", "Bono East"], ["  Bono   East ", "Bono East"], ["Northern Region", "Northern"],
    ["NorthEast", "North East"], ["north-east", "North East"], ["greater accra", "Greater Accra"], ["Western north", "Western North"], ["Oti region", "Oti"]])("%s → %s", (raw, want) => {
    expect(matchRegion(raw)).toBe(want);
  });
  it("keeps similar names apart", () => {
    expect(matchRegion("Bono")).toBe("Bono"); expect(matchRegion("Western")).toBe("Western");
    expect(matchRegion("North")).toBeUndefined();            // could be Northern or North East — don’t guess
    expect(matchRegion("Narnia")).toBeUndefined(); expect(matchRegion("")).toBeUndefined(); expect(matchRegion(undefined)).toBeUndefined();
  });
  it("evaluateAdd stores the canonical name, not what was typed", () => {
    const body = "### GitHub username\n\nama\n\n### City or town\n\nTechiman\n\n### Region\n\nbono-east\n\n### Consent\n\n- [x] ok";
    const r = evaluateAdd({ body, author: "ama", ghUser: { login: "ama", type: "User" } });
    expect(r.status).toBe("added"); expect(r.entry.region).toBe("Bono East");
  });
});

describe("showPrefs", () => {
  it("defaults to everything when the section is missing (old issues)", () => {
    expect(showPrefs("### GitHub username\n\noctocat")).toEqual({ bio: true, langs: true, stars: true, joined: true, links: true, present: false });
  });
  it("only the ticked boxes are allowed", () => {
    const body = "### What may we show?\n\n- [X] My bio\n- [ ] My top languages\n- [x] My stars total\n- [ ] The year I joined GitHub\n- [ ] My company and website\n";
    expect(showPrefs(body)).toMatchObject({ bio: true, langs: false, stars: true, joined: false, links: false, present: true });
  });
});

describe("update-me + duplicate guard", () => {
  const gh = { login: "octo", type: "User" };
  const form = (fields) => Object.entries(fields).map(([k, v]) => `### ${k}\n\n${v}`).join("\n\n");
  const consent = "### consent\n\n- [X] I confirm this is my own account and I'm happy for the listing to be updated as above.";

  it("update-me keeps current city/region when the fields are blank", () => {
    const r = evaluateAdd({ body: form({ "github username": "octo", "city or town": "", region: "" }) + "\n\n" + consent, author: "octo", ghUser: gh, existing: [{ login: "octo", city: "Wa", region: "Upper West" }], allowUpdate: true });
    expect(r.status).toBe("updated");
    expect(r.entry.city).toBe("Wa");
    expect(r.entry.region).toBe("Upper West");
  });

  it("update-me applies a new city and region", () => {
    const r = evaluateAdd({ body: form({ "github username": "octo", "city or town": "Ho", region: "Volta" }) + "\n\n" + consent, author: "octo", ghUser: gh, existing: [{ login: "octo", city: "Wa", region: "Upper West" }], allowUpdate: true });
    expect(r.entry).toMatchObject({ city: "Ho", region: "Volta" });
  });

  it("update-me without an existing entry needs the full fields", () => {
    const r = evaluateAdd({ body: form({ "github username": "octo", "city or town": "", region: "" }) + "\n\n" + consent, author: "octo", ghUser: gh, allowUpdate: true });
    expect(r.status).toBe("rejected");
    expect(r.reasons.join(" ")).toContain("couldn’t find an existing entry");
  });

  it("flags a duplicate when the login already has an open request", () => {
    const r = evaluateAdd({ body: form({ "github username": "octo", "city or town": "Accra", region: "Greater Accra", consent: "- [X] yes" }), author: "octo", ghUser: gh, openLogins: ["OCTO"] });
    expect(r.status).toBe("rejected");
    expect(r.duplicate).toBe(true);
    expect(r.reasons[0]).toContain("already an open request");
  });

  it("update-me with no toggles ticked carries over prior show prefs", () => {
    const prior = { login: "octo", city: "Wa", region: "Upper West", show: { bio: false, langs: true, stars: false, joined: true, links: false } };
    const body = form({ "github username": "octo", "city or town": "Ho", region: "Volta" }) + "\n\n" +
      "### What may we show?\n\n- [ ] My bio\n- [ ] My top languages\n\n" + consent;
    const r = evaluateAdd({ body, author: "octo", ghUser: gh, existing: [prior], allowUpdate: true });
    expect(r.entry.show).toEqual({ bio: false, langs: true, stars: false, joined: true, links: false });
  });
});
