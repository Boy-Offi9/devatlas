// Pulls Ghana's rows out of GitHub's open Innovation Graph (github/innovationgraph) and writes
// data/context.json — country-wide numbers the UI shows next to devatlas's own sample.
//
//   node scripts/fetch-innovation-graph.mjs            # economy GH
//   ECONOMY=KE node scripts/fetch-innovation-graph.mjs
//
// No token needed. The Innovation Graph locates people by IP address and only reports
// economies with 100+ developers; devatlas uses the location people write on their profile —
// the two are complementary views, so the UI labels them separately.
import { writeFileSync, mkdirSync } from "node:fs";

const ECONOMY = process.env.ECONOMY ?? "GH";
const BASE = "https://raw.githubusercontent.com/github/innovationgraph/main/data/";

/** minimal CSV parser (handles quoted fields with commas) */
function parseCSV(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const cells = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ",") { cells.push(cur); cur = ""; }
      else cur += c;
    }
    cells.push(cur); rows.push(cells);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
async function table(name) {
  const res = await fetch(`${BASE}${name}.csv`);
  if (!res.ok) throw new Error(`${name}.csv → ${res.status}`);
  return parseCSV(await res.text());
}
const key = (r) => Number(r.year) * 10 + Number(r.quarter);
const mine = (rows) => rows.filter((r) => r.iso2_code === ECONOMY).sort((a, b) => key(a) - key(b));

const developers = mine(await table("developers"));
if (!developers.length) throw new Error(`no rows for economy ${ECONOMY}`);
const last = developers.at(-1);
const latest = { year: Number(last.year), quarter: Number(last.quarter) };
const same = (r, y, q) => Number(r.year) === y && Number(r.quarter) === q;

async function metric(name) {
  const rows = mine(await table(name));
  const now = rows.find((r) => same(r, latest.year, latest.quarter));
  const prev = rows.find((r) => same(r, latest.year - 1, latest.quarter));
  return { latest: Number(now?.[name] ?? 0), yearAgo: prev ? Number(prev[name]) : null };
}

const languages = mine(await table("languages")).filter((r) => same(r, latest.year, latest.quarter))
  .sort((a, b) => Number(b.num_pushers) - Number(a.num_pushers)).slice(0, 10)
  .map((r) => ({ name: r.language, type: r.language_type, developers: Number(r.num_pushers) }));

const collab = new Map();
for (const r of await table("economy_collaborators")) {
  if (!same(r, latest.year, latest.quarter)) continue;
  const other = r.source === ECONOMY ? r.destination : r.destination === ECONOMY ? r.source : null;
  if (other) collab.set(other, (collab.get(other) ?? 0) + Number(r.weight));
}

const out = {
  source: "GitHub Innovation Graph",
  url: `https://innovationgraph.github.com/economies/${ECONOMY.toLowerCase()}`,
  economy: ECONOMY,
  latest,
  developers: developers.map((r) => ({ y: Number(r.year), q: Number(r.quarter), v: Number(r.developers) })),
  gitPushes: await metric("git_pushes"),
  repositories: await metric("repositories"),
  organizations: await metric("organizations"),
  languages,
  collaborators: [...collab].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([code, weight]) => ({ code, weight })),
};
mkdirSync("data", { recursive: true });
writeFileSync("data/context.json", JSON.stringify(out, null, 2) + "\n");
console.log(`wrote data/context.json — ${ECONOMY} ${latest.year} Q${latest.quarter}: ${out.developers.at(-1).v.toLocaleString()} developers, ${languages.length} languages, ${out.collaborators.length} collaborators`);
