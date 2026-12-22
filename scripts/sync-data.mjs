// Copies the indexer's output into public/ so Vite serves/ships it as /data/gh.json.
import { cpSync, existsSync, mkdirSync } from "node:fs";
mkdirSync("public/data", { recursive: true });
for (const f of ["gh.json", "context.json"]) {      // context.json is optional (npm run context)
  if (existsSync(`data/${f}`)) { cpSync(`data/${f}`, `public/data/${f}`); console.log(`synced data/${f}`); }
}
