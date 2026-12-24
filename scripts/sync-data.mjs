// Copies the indexer's output into public/ so Vite serves/ships it as /data/gh.json,
// and merges the community list (data/manual.json) into the shipped copy.
//
// The indexer only merges manual.json when it runs (weekly cron), but a submission can
// land mid-week — without this merge a new "Add me" entry wouldn't show on the site
// until the next full re-index. Merging at build time means every deploy ships it.
// The indexer still owns the real merge at re-index time; entries that later pass the
// full sweep replace these build-time stand-ins.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { applyManualToDataset } from "./lib/dataset-merge.mjs";

mkdirSync("public/data", { recursive: true });
for (const f of ["gh.json", "context.json"]) {      // context.json is optional (npm run context)
  if (existsSync(`data/${f}`)) { cpSync(`data/${f}`, `public/data/${f}`); console.log(`synced data/${f}`); }
}

if (existsSync("data/manual.json") && existsSync("public/data/gh.json")) {
  const gh = JSON.parse(readFileSync("public/data/gh.json", "utf8"));
  const changed = applyManualToDataset(gh, JSON.parse(readFileSync("data/manual.json", "utf8")));
  if (changed) {
    gh.updated = new Date().toISOString();
    writeFileSync("public/data/gh.json", JSON.stringify(gh));
    console.log(`merged ${changed} manual entr${changed === 1 ? "y" : "ies"} into the shipped dataset`);
  }
}
