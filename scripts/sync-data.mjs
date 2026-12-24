// Copies indexer output to public/ and merges data/manual.json into the shipped copy at build time.
// The indexer's weekly sweep is the authoritative merge; these build-time stand-ins ship new
// submissions on the next deploy instead of waiting for it, and the next sweep replaces them.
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
