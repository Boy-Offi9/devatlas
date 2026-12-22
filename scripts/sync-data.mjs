// Copies the indexer's output into public/ so Vite serves/ships it as /data/gh.json,
// and merges the community list (data/manual.json) into the shipped copy.
//
// The indexer only merges manual.json when it runs (weekly cron), but a submission can
// land mid-week — without this merge a new "Add me" entry wouldn't show on the site
// until the next full re-index. Merging at build time means every deploy ships it.
// The indexer still owns the real merge at re-index time; entries that later pass the
// full sweep replace these build-time stand-ins.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("public/data", { recursive: true });
for (const f of ["gh.json", "context.json"]) {      // context.json is optional (npm run context)
  if (existsSync(`data/${f}`)) { cpSync(`data/${f}`, `public/data/${f}`); console.log(`synced data/${f}`); }
}

if (existsSync("data/manual.json") && existsSync("public/data/gh.json")) {
  const manual = JSON.parse(readFileSync("data/manual.json", "utf8"));
  const gh = JSON.parse(readFileSync("public/data/gh.json", "utf8"));
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  let changed = 0;
  for (const e of manual ?? []) {
    if (!e?.login || !e?.city || !e?.region) continue;
    const target = gh.regions.find((r) => r.name === e.region);
    if (!target) continue;
    const isDev = (d) => same(d.login, e.login);
    const anywhere = gh.regions.flatMap((r) => r.devs).find(isDev);
    if (anywhere) {
      if (same(anywhere.region, e.region) && anywhere.city === e.city) continue;  // already correct
      for (const r of gh.regions) {                       // moved: drop from the old region
        const i = r.devs.findIndex(isDev);
        if (i >= 0 && r.name !== e.region) { r.devs.splice(i, 1); r.count = r.devs.length; }
      }
      if (!target.devs.some(isDev)) {
        target.devs.push({
          ...anywhere, city: e.city, region: e.region, manual: true,
        });
        target.count = target.devs.length;
        changed++;
      }
    } else {
      // not swept yet: a stand-in entry from what the submission workflow fetched,
      // so the person appears with real numbers; the weekly enrich pass replaces it
      target.devs.push({
        login: e.login, name: e.name ?? e.login, bio: "", city: e.city, region: e.region,
        followers: e.followers ?? 0, repos: e.repos ?? 0, id: e.id,
        url: `https://github.com/${e.login}`, manual: true,
      });
      target.count = target.devs.length;
      changed++;
    }
  }
  if (changed) {
    gh.updated = new Date().toISOString();
    writeFileSync("public/data/gh.json", JSON.stringify(gh));
    console.log(`merged ${changed} manual entr${changed === 1 ? "y" : "ies"} into the shipped dataset`);
  }
}
