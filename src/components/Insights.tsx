import { useState } from "react";
import type { Context } from "../types";
import type { Stats as StatsData } from "../lib/stats";
import type { Concentration } from "../lib/insights";
import { Stats } from "./Stats";
import { ContextPanel } from "./ContextPanel";

interface Props {
  stats: StatsData;
  context: Context | null;
  concentration: Concentration | null;
  activity: { active: number; total: number } | null;
  joined: { year: number; count: number }[] | null;
  onRegion: (name: string) => void;
}

/** Two views of the same question: what devatlas has indexed, and what GitHub reports for the country. */
export function Insights({ stats, context, concentration, activity, joined, onRegion }: Props) {
  const [tab, setTab] = useState<"index" | "github">("index");
  return (
    <section className="glance" aria-label="Ghana at a glance">
      {context && (
        <div className="tabs" role="tablist" aria-label="insight view">
          <button role="tab" type="button" id="tab-index" aria-selected={tab === "index"} aria-controls="panel-index" onClick={() => setTab("index")}>Our index</button>
          <button role="tab" type="button" id="tab-github" aria-selected={tab === "github"} aria-controls="panel-github" onClick={() => setTab("github")}>Ghana on GitHub</button>
        </div>
      )}
      {tab === "index" || !context ? (
        <div role="tabpanel" id="panel-index" aria-labelledby="tab-index">
          <Stats stats={stats} concentration={concentration} activity={activity} joined={joined} onRegion={onRegion} />
        </div>
      ) : (
        <div role="tabpanel" id="panel-github" aria-labelledby="tab-github">
          <ContextPanel ctx={context} indexed={stats.developers} />
        </div>
      )}
    </section>
  );
}
