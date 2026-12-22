import { ExternalLink, GitFork, Network, Users, Rocket, Building2 } from "lucide-react";
import type { Context } from "../types";
import { coveragePct, fmtPct, pctChange } from "../lib/insights";
import { Sparkline } from "./Sparkline";

const region = (code: string) => {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; }
};

function Delta({ now, prev }: { now: number; prev: number | null }) {
  const p = pctChange(now, prev);
  return p == null ? null : <em className={p >= 0 ? "up" : "down"}>{p >= 0 ? "+" : ""}{p}% yr/yr</em>;
}

/** “Ghana on GitHub”: country-wide numbers next to devatlas’s own sample, so the
 *  reader can see how much of the picture the index covers. */
export function ContextPanel({ ctx, indexed }: { ctx: Context; indexed: number }) {
  const series = ctx.developers;
  const first = series[0]!, last = series[series.length - 1]!;
  const accounts = last.v;
  const maxLang = ctx.languages[0]?.developers ?? 1;
  const quarter = `Q${ctx.latest.quarter} ${ctx.latest.year}`;
  const growth = first.v ? last.v / first.v : 0;
  return (
    <div className="ctx">
      <p className="ctx-note">
        Country-wide totals from GitHub’s open <a href={ctx.url} target="_blank" rel="noopener noreferrer">Innovation Graph<ExternalLink size={12} aria-hidden /></a>, {quarter}. GitHub places people by the IP address they use, not by what they type into their profile — so this complements the index below rather than matching it.
      </p>

      <div className="tiles">
        <div className="tile"><Users size={16} aria-hidden /><b>{accounts.toLocaleString()}</b><span>developer accounts</span><Delta now={accounts} prev={series.find((p) => p.y === ctx.latest.year - 1 && p.q === ctx.latest.quarter)?.v ?? null} /></div>
        <div className="tile"><Rocket size={16} aria-hidden /><b>{ctx.gitPushes.latest.toLocaleString()}</b><span>code pushes / quarter</span><Delta now={ctx.gitPushes.latest} prev={ctx.gitPushes.yearAgo} /></div>
        <div className="tile"><GitFork size={16} aria-hidden /><b>{ctx.repositories.latest.toLocaleString()}</b><span>repositories</span><Delta now={ctx.repositories.latest} prev={ctx.repositories.yearAgo} /></div>
        <div className="tile"><Building2 size={16} aria-hidden /><b>{ctx.organizations.latest.toLocaleString()}</b><span>organizations</span><Delta now={ctx.organizations.latest} prev={ctx.organizations.yearAgo} /></div>
      </div>

      <h3 className="glance-title">developer accounts since {first.y}</h3>
      <Sparkline
        values={series.map((p) => p.v)}
        labels={[`${first.y} Q${first.q} · ${first.v.toLocaleString()}`, `${last.y} Q${last.q} · ${last.v.toLocaleString()}${growth >= 1.5 ? ` · ${growth.toFixed(1)}×` : ""}`]}
        ariaLabel={`Developer accounts in Ghana grew from ${first.v.toLocaleString()} to ${last.v.toLocaleString()}`}
      />

      <h3 className="glance-title">top languages · developers pushing code in {quarter}</h3>
      <div className="bars">
        {ctx.languages.slice(0, 8).map((l) => (
          <div className={`barrow static${l.type === "markup" ? " muted" : ""}`} key={l.name} title={l.type === "markup" ? "markup language" : "programming language"}>
            <span className="bn">{l.name}</span>
            <span className="bt"><i style={{ width: `${(l.developers / maxLang) * 100}%` }} /></span>
            <span className="bc">{l.developers.toLocaleString()}</span>
          </div>
        ))}
      </div>

      {ctx.collaborators.length > 0 && (
        <>
          <h3 className="glance-title"><Network size={13} aria-hidden /> most collaboration with</h3>
          <div className="chips lang-chips">{ctx.collaborators.slice(0, 5).map((c) => <span key={c.code}>{region(c.code)}</span>)}</div>
        </>
      )}

      <p className="callout">
        <b>Reading this next to the index:</b> devatlas lists {indexed.toLocaleString()} profiles — the most-followed developers in each city, about <b>{fmtPct(coveragePct(indexed, accounts))}</b> of the {accounts.toLocaleString()} accounts GitHub places in Ghana. Think of it as a spotlight on visible developers, not a census.
      </p>
    </div>
  );
}
