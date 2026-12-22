import { CodeXml, Medal, Percent, Users, UserPlus } from "lucide-react";
import type { RegionInsight } from "../lib/insights";
import { fmtPct } from "../lib/insights";

const ordinal = (n: number) => `#${n}`;

export function RegionInsights({ r }: { r: RegionInsight }) {
  return (
    <div className="region-insights">
      <div className="tiles">
        <div className="tile"><Percent size={16} aria-hidden /><b>{fmtPct(r.shareOfGhana)}</b><span>of Ghana’s index</span></div>
        <div className="tile"><Users size={16} aria-hidden /><b>{ordinal(r.rankByCount)}<small> / {r.regions}</small></b><span>by developers</span></div>
        <div className="tile"><UserPlus size={16} aria-hidden /><b>{r.followers.toLocaleString()}</b><span>total followers</span></div>
        <div className="tile"><Medal size={16} aria-hidden /><b>{ordinal(r.rankByFollowers)}<small> / {r.regions}</small></b><span>by followers · avg {r.avgFollowers.toLocaleString()}</span></div>
      </div>
      {r.languages && (
        <div className="chips lang-chips" aria-label="top languages in this region">
          {r.languages.map((l) => <span key={l.name}><CodeXml size={13} aria-hidden />{l.name} <i>{l.count}</i></span>)}
        </div>
      )}
    </div>
  );
}
