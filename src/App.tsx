import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Database, Download, Info, Cog, Search, UserPlus, X } from "lucide-react";
import { THEMES, type Context, type Dataset, type Theme } from "./types";
import { INLINE, loadContext, loadDataset } from "./lib/data";
import { byRank, buildRanking } from "./lib/rank";
import { isEmpty, matches, parseQuery } from "./lib/query";
import { devHash, parseHash, regionHash } from "./lib/route";
import { initialTheme, saveTheme } from "./lib/theme";
import { Globe } from "./components/Globe";
import { DevList } from "./components/DevList";
import { DevCard } from "./components/DevCard";
import { AddYourself } from "./components/AddYourself";
import { Insights } from "./components/Insights";
import { RegionInsights } from "./components/RegionInsights";
import { activity, concentration, joinedByYear, regionInsight } from "./lib/insights";
import { computeStats } from "./lib/stats";

type View = { kind: "all" } | { kind: "region"; name: string } | { kind: "page"; name: string };

const go = (hash: string) => { location.hash = hash; };
const stampOf = (ds: Dataset) => new Date(ds.updated).toISOString().slice(0, 10);

export default function App() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [view, setView] = useState<View>({ kind: "all" });
  const [devLogin, setDevLogin] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const chips = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
    const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
    if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);   // phone browser chrome follows the theme
  }, [theme]);

  useEffect(() => { loadDataset().then(setDs).catch((e) => setError(String(e))); loadContext().then(setContext); }, []);
  const ranking = useMemo(() => (ds ? buildRanking(ds) : null), [ds]);

  // hash → state (region/all pick the list, dev-<login> opens the card, #about etc. just scroll)
  useEffect(() => {
    if (!ds || !ranking) return;
    const names = ds.regions.map((r) => r.name);
    const apply = (initial: boolean) => {
      const r = parseHash(location.hash, names);
      if (!r) { if (initial) setView({ kind: "all" }); return; }
      if (r.kind === "add") { setAdding(true); setDevLogin(null); return; }
      setAdding(false);
      if (r.kind === "dev") { setDevLogin(ranking.byLogin.has(r.login) ? r.login : null); return; }
      if (r.kind === "page") {
        setDevLogin(null); setView(r);
        // the page renders under the hero, so bring it into view (scrolling to the top would show only the hero).
        // First load (a shared /#dataset link) jumps instantly — a smooth scroll gets cut short while the page settles.
        setTimeout(() => document.getElementById("region")?.scrollIntoView({ behavior: initial ? "instant" : "smooth", block: "start" }), 0);
        return;
      }
      setDevLogin(null);
      setView(r);
    };
    apply(true);
    const on = () => apply(false);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [ds, ranking]);

  const query = useMemo(() => parseQuery(q), [q]);
  const searching = !isEmpty(query);
  const showPage = view.kind === "page" && !searching;      // typing in the search box takes you back to results

  // the list currently on screen — the card’s ← → walk through exactly this
  const list = useMemo(() => {
    if (!ds || !ranking) return [];
    if (searching) return ranking.all.filter((d) => matches(d, query));
    if (view.kind === "region") return [...(ds.regions.find((r) => r.name === view.name)?.devs ?? [])].sort(byRank);
    return ranking.all;
  }, [ds, ranking, searching, query, view]);

  const stats = useMemo(() => (ds && ranking ? computeStats(ds, ranking.all) : null), [ds, ranking]);
  const insights = useMemo(() => (stats && ranking ? {
    concentration: concentration(stats, ranking.all),
    activity: activity(ranking.all),
    joined: joinedByYear(ranking.all),
  } : null), [stats, ranking]);
  const regionStats = useMemo(
    () => (ds && ranking && view.kind === "region" ? regionInsight(ds, ranking, view.name) : null), [ds, ranking, view]);
  const cities = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of ds?.regions ?? []) for (const d of r.devs) m.set(d.city, d.region);
    return [...m].map(([city, region]) => ({ city, region }));
  }, [ds]);
  const regions = useMemo(() => ds?.regions.map((r) => ({ name: r.name, count: r.count })) ?? [], [ds]);
  const viewHash = view.kind === "region" ? regionHash(view.name) : "#all";
  const activeRegion = view.kind === "region" ? view.name : null;

  const selectRegion = useCallback((name: string) => {
    setQ("");
    go(regionHash(name));
    document.getElementById("region")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // keep the active region chip centred in the (phone) scroll strip
  useEffect(() => {
    const nav = chips.current, on = nav?.querySelector<HTMLElement>("button.on");
    if (nav && on) nav.scrollTo?.({ left: on.offsetLeft - nav.clientWidth / 2 + on.clientWidth / 2, behavior: "smooth" });
  }, [activeRegion, ds]);
  // desktop: "/" jumps to search (like GitHub); skipped while typing or with the card open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      search.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const toResults = () => document.getElementById("region")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const toGlobe = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const dev = devLogin && ranking ? ranking.byLogin.get(devLogin) : undefined;
  const at = dev ? list.findIndex((d) => d.login === dev.login) : -1;
  const nav = (dir: -1 | 1) => { const n = list[at + dir]; if (n) go(devHash(n.login)); };

  // about / method / dataset (+ “get listed”) are standalone pages: #about, #method, #dataset
  const aboutSection = (id: "about" | "method" | "listed" | "dataset") => (
    <section id={id}>
      {id === "about" && (
        <>
          <h3>about</h3>
          <p>devatlas is an open index of where developers build, starting with Ghana’s 16 administrative regions. There is no sign-in and no tracking: the whole dataset is one static file and every query runs in your browser.</p>
        </>
      )}
      {id === "method" && (
        <>
          <h3>method</h3>
          <p>A small Go indexer searches the public GitHub API for users by city, maps each city to its administrative region, ranks them by followers and fetches full profiles for the top few per city. Profiles are de-duplicated across cities, and any profile whose free-text location does not read as Ghana is dropped.</p>
          <p>Followers are a popularity signal, not a measure of skill, and only public profiles that list a location can appear. Treat the ranking as a starting point for discovery, not a verdict.</p>
        </>
      )}
      {id === "listed" && (
        <>
          <h3>get listed · or not</h3>
          <p>People are found from the location on their public GitHub profile. If yours is empty or vague, <button type="button" className="linklike" onClick={() => go("#add-me")}>add yourself</button> and say where you are — a bot checks the request comes from your own account and lists you as “self-added location”. If you’d rather not be listed at all, open a “Remove me” issue and you’ll stay off the list.</p>
        </>
      )}
      {id === "dataset" && (
        <>
          <h3>dataset</h3>
          <p>
            {ranking && ds ? `${ranking.all.length.toLocaleString()} developers across ${ds.regions.length} regions, snapshot ${stampOf(ds)}. ` : ""}
            {INLINE
              ? "This copy of the page has the dataset bundled in; the full site offers it as a JSON download. "
              : <><a href={`${import.meta.env.BASE_URL}data/gh.json`} download="devatlas-ghana.json"><Download size={14} aria-hidden />Download the JSON</a>. </>}
            Free to reuse; the underlying profile data belongs to the individual GitHub users.
          </p>
        </>
      )}
    </section>
  );

  const pageLink = (name: "about" | "method" | "dataset", label: string, Icon: typeof Info) => (
    <a key={name} href={`#${name}`} aria-current={view.kind === "page" && view.name === name ? "page" : undefined} className={view.kind === "page" && view.name === name ? "on" : ""}>
      <Icon size={14} aria-hidden /><span>{label}</span>
    </a>
  );

  return (
    <>
      <header>
        <div className="mark"><b>dev</b>atlas<span style={{ color: "var(--hot)" }}>.</span></div>
        <div className="right">
          <button type="button" className="addbtn" onClick={() => go("#add-me")} aria-label="Add yourself" title="Add yourself">
            <UserPlus size={16} aria-hidden /><span>Add me</span>
          </button>
          <nav aria-label="pages">
            {pageLink("about", "about", Info)}
            {pageLink("method", "method", Cog)}
            {pageLink("dataset", "dataset", Database)}
          </nav>
          <div className="themes" role="group" aria-label="theme">
            {THEMES.map((t) => (
              <button key={t} type="button" data-t={t} aria-label={`${t} theme`} title={`${t} theme`} aria-pressed={t === theme} onClick={() => setTheme(t)} />
            ))}
          </div>
        </div>
      </header>
      <nav className="page-tabs" aria-label="pages">
        {pageLink("about", "about", Info)}
        {pageLink("method", "method", Cog)}
        {pageLink("dataset", "dataset", Database)}
      </nav>

      {view.kind !== "page" && (
      <section className="hero">
        <div className="stage">
          <div className="intro">
            <div className="kicker">an open index · no sign-in · no tracking</div>
            <h1>Every developer,<br />on the <em>map</em>.</h1>
            <div className="sub">an open index of where developers build · ranked by region</div>
          </div>
          <Globe regions={regions} active={activeRegion} theme={theme} onSelect={selectRegion} />
          <div className="search">
            <div className="querybar">
              <Search size={16} className="qicon" aria-hidden />
              <input
                id="q" ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape" && q) setQ(""); }}
                placeholder="try: accra · followers>100" spellCheck={false} autoComplete="off" aria-label="filter developers"
              />
              {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => setQ("")}><X size={16} /></button>}
            </div>
            <div className="hint">
              {searching && ds
                ? <button type="button" onClick={toResults}>{list.length} match{list.length === 1 ? "" : "es"} · see results <ArrowDown size={13} aria-hidden /></button>
                : <><span className="touch-only">tap</span><span className="mouse-only">click</span> anyone for their card · searches never leave this page<span className="mouse-only"> · press <kbd>/</kbd> to search</span></>}
            </div>
          </div>
        </div>
      </section>
      )}

      <section className="region" id="region" aria-live="polite">
        {error && <div className="meta">dataset failed to load: {error}</div>}
        {!ds && !error && <div className="meta">loading the atlas…</div>}
        {ds && ranking && showPage && view.kind === "page" && (
          <div className="about">
            <div className="topline">
              <div className="kicker">devatlas · {view.name}</div>
              <a className="toglobe" href="#all">back to the atlas</a>
            </div>
            {aboutSection(view.name as "about" | "method" | "dataset")}
            {view.name === "about" && aboutSection("listed")}
          </div>
        )}
        {ds && ranking && !showPage && (
          searching ? (
            <>
              <div className="topline"><div className="kicker">region index · ghana</div><button type="button" className="toglobe" onClick={toGlobe}><ArrowUp size={13} aria-hidden />globe</button></div>
              <h2>“{query.words.join(" ") || q.trim()}”</h2>
              <div className="meta">{list.length} of {ranking.all.length} developers match · snapshot {stampOf(ds)}</div>
              {list.length
                ? <DevList key={q} devs={list} showRegion onOpen={(l) => go(devHash(l))} />
                : <div className="meta" style={{ marginTop: 18 }}>no matches — try a wider query, or <button type="button" className="linklike" onClick={() => go("#add-me")}>add yourself</button></div>}
            </>
          ) : (
            <>
              <div className="topline">
                <div className="kicker">{view.kind === "region" ? "region index" : "region index · ghana"}</div>
                <button type="button" className="toglobe" onClick={toGlobe}><ArrowUp size={13} aria-hidden />globe</button>
              </div>
              <h2>{view.kind === "region" ? view.name : "All of Ghana"}</h2>
              <div className="meta">
                {list.length} developer{list.length === 1 ? "" : "s"} indexed
                {view.kind === "all" && ` · ${ds.regions.length} regions`} · snapshot {stampOf(ds)} · ranked by followers
              </div>
              {view.kind === "all" && stats && insights && (
                <Insights stats={stats} context={context} {...insights} onRegion={selectRegion} />
              )}
              {regionStats && <RegionInsights r={regionStats} />}
              <nav className="regions" aria-label="regions" ref={chips}>
                <button type="button" className={view.kind === "all" ? "on" : ""} onClick={() => go("#all")}>all</button>
                {ds.regions.map((r) => (
                  <button key={r.name} type="button" className={r.name === activeRegion ? "on" : ""} onClick={() => go(regionHash(r.name))}>
                    {r.name} <i>{r.count}</i>
                  </button>
                ))}
              </nav>
              <DevList key={viewHash} devs={list} showRegion={view.kind === "all"} onOpen={(l) => go(devHash(l))} />
              <button type="button" className="cta" onClick={() => go("#add-me")}><UserPlus size={16} aria-hidden />Not listed, or listed in the wrong place? Add yourself</button>
            </>
          )
        )}
      </section>

      <footer className="footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <div className="kicker">devatlas</div>
            <p>an open index of where developers build — Ghana first.</p>
            <p className="footer-meta">public data from the GitHub API{ds ? <> · snapshot <time>{stampOf(ds)}</time></> : null}</p>
          </div>
          <nav className="footer-col" aria-label="atlas">
            <h3>atlas</h3>
            <a href="#all">all of ghana</a>
            <a href="#add-me">add yourself</a>
            <a href="#dataset">the dataset</a>
          </nav>
          <nav className="footer-col" aria-label="about">
            <h3>project</h3>
            <a href="#about">about</a>
            <a href="#method">method</a>
            <a href="https://github.com/Boy-Offi9/devatlas" target="_blank" rel="noreferrer">github</a>
          </nav>
          <nav className="footer-col" aria-label="legal">
            <h3>legal</h3>
            <a href="https://github.com/Boy-Offi9/devatlas/blob/main/LICENSE" target="_blank" rel="noreferrer">mit license</a>
            <a href="https://github.com/Boy-Offi9/devatlas/issues" target="_blank" rel="noreferrer">report an issue</a>
          </nav>
        </div>
        <div className="footer-base"><span>© 2026 boy offi9</span><span>nothing here is a black box</span></div>
      </footer>

      {adding && ranking && (
        <AddYourself
          known={ranking.byLogin} cities={cities}
          onClose={() => go(viewHash)}
          onOpenDev={(l) => go(devHash(l))}
        />
      )}
      {dev && ranking && (
        <DevCard
          dev={dev} ranking={ranking}
          onClose={() => go(viewHash)}
          onNav={nav} hasPrev={at > 0} hasNext={at >= 0 && at < list.length - 1}
          position={at >= 0 ? { index: at + 1, total: list.length } : null}
        />
      )}
    </>
  );
}
