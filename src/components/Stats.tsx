import { useState } from "react";
import { Activity, CodeXml, Landmark, MapPin, Scale, Sparkles, UserPlus, Users } from "lucide-react";
import { ESTABLISHED, type Stats as StatsData } from "../lib/stats";
import { fmtPct, type Concentration } from "../lib/insights";

interface Props {
  stats: StatsData;
  concentration: Concentration | null;
  activity: { active: number; total: number } | null;
  joined: { year: number; count: number }[] | null;
  onRegion: (name: string) => void;
}

const FOLD = 6;

export function Stats({ stats, concentration, activity, joined, onRegion }: Props) {
  const [open, setOpen] = useState(false);
  const rows = open ? stats.perRegion : stats.perRegion.slice(0, FOLD);
  const max = stats.perRegion[0]?.count ?? 1;
  return (
    <>
      <div className="tiles">
        <div className="tile"><Users size={16} aria-hidden /><b>{stats.developers.toLocaleString()}</b><span>developers</span></div>
        <div className="tile"><MapPin size={16} aria-hidden /><b>{stats.regions}</b><span>regions</span></div>
        <div className="tile"><UserPlus size={16} aria-hidden /><b>{stats.followers.toLocaleString()}</b><span>total followers</span></div>
        <div className="tile"><Sparkles size={16} aria-hidden /><b>{stats.established.toLocaleString()}</b><span>with {ESTABLISHED}+ followers</span></div>
      </div>

      <ul className="callouts">
        {concentration?.topRegion && (
          <li><Landmark size={16} aria-hidden /><span><b>{fmtPct(concentration.topRegion.share)}</b> of indexed developers are in {concentration.topRegion.name}; the three biggest regions hold <b>{fmtPct(concentration.top3Share)}</b>.</span></li>
        )}
        {concentration && (
          <li><Scale size={16} aria-hidden /><span>The 10 most-followed developers hold <b>{fmtPct(concentration.top10FollowerShare)}</b> of all followers.</span></li>
        )}
        {activity && (
          <li><Activity size={16} aria-hidden /><span><b>{fmtPct((activity.active / activity.total) * 100)}</b> pushed code in the last 90 days ({activity.active} of {activity.total} with data).</span></li>
        )}
      </ul>

      <h3 className="glance-title">developers per region</h3>
      <div className="bars">
        {rows.map((r) => (
          <button type="button" key={r.name} className="barrow" onClick={() => onRegion(r.name)} aria-label={`${r.name}: ${r.count} developers`}>
            <span className="bn">{r.name}</span>
            <span className="bt"><i style={{ width: `${(r.count / max) * 100}%` }} /></span>
            <span className="bc">{r.count}</span>
          </button>
        ))}
      </div>
      {stats.perRegion.length > FOLD && (
        <button type="button" className="more" onClick={() => setOpen((v) => !v)}>
          {open ? "show fewer regions" : `show all ${stats.perRegion.length} regions`}
        </button>
      )}

      {joined && (
        <>
          <h3 className="glance-title">accounts by join year</h3>
          <div className="years" role="img" aria-label={`Accounts by join year, ${joined[0]!.year} to ${joined[joined.length - 1]!.year}`}>
            {joined.map((j) => (
              <div key={j.year} title={`${j.year}: ${j.count}`}><i style={{ height: `${(j.count / Math.max(...joined.map((x) => x.count))) * 100}%` }} /><span>{String(j.year).slice(2)}</span></div>
            ))}
          </div>
        </>
      )}

      {stats.languages && (
        <>
          <h3 className="glance-title">most-used languages</h3>
          <div className="chips lang-chips">
            {stats.languages.map((l) => <span key={l.name}><CodeXml size={13} aria-hidden />{l.name} <i>{l.count}</i></span>)}
          </div>
        </>
      )}
    </>
  );
}
