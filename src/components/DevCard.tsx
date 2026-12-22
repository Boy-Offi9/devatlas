import { useEffect, useRef, useState, type TouchEvent } from "react";
import { Building2, Check, ChevronLeft, ChevronRight, CodeXml, Globe, Link2, MapPin, Medal, Share2, Star, Trophy, Users, GitBranch, UserCheck, X, ArrowUpRight, type LucideIcon } from "lucide-react";
import type { Dev } from "../types";
import { topPercent, type Ranking } from "../lib/rank";
import { badgesFor, type BadgeIcon } from "../lib/badges";
import { Avatar } from "./Avatar";
import { GithubMark } from "./GithubMark";

interface Props {
  dev: Dev;
  ranking: Ranking;
  onClose: () => void;
  onNav: (dir: -1 | 1) => void;
  hasPrev: boolean;
  hasNext: boolean;
  /** where this dev sits in the list the card was opened from */
  position: { index: number; total: number } | null;
}

const BADGE_ICON: Record<BadgeIcon, LucideIcon> = { trophy: Trophy, medal: Medal, users: Users, repo: GitBranch, star: Star };

/** Only http(s) links are ever rendered from profile data. */
function webLink(raw?: string): { href: string; label: string } | null {
  if (!raw) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.protocol === "https:" || u.protocol === "http:" ? { href: u.href, label: u.host + (u.pathname === "/" ? "" : u.pathname) } : null;
  } catch { return null; }
}
const githubUrl = (d: Dev) => (/^https:\/\/github\.com\//.test(d.url) ? d.url : `https://github.com/${encodeURIComponent(d.login)}`);

function RankLine({ icon: Icon, label, rank, total }: { icon: LucideIcon; label: string; rank: number; total: number }) {
  const pct = topPercent(rank, total);
  return (
    <div>
      <div className="rank-line">
        <span><Icon size={14} aria-hidden />{label}</span>
        <span><b>#{rank}</b> of {total} · top {pct}%</span>
      </div>
      <div className="bar" aria-hidden><i style={{ width: `${((total - rank + 1) / total) * 100}%` }} /></div>
    </div>
  );
}

export function DevCard({ dev, ranking, onClose, onNav, hasPrev, hasNext, position }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [copied, setCopied] = useState<"" | "copied" | "failed">("");

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>(".top")?.focus({ preventScroll: true });   // don’t park a focus ring on ×
    return () => { if (d?.open) d.close(); };
  }, []);
  useEffect(() => { setCopied(""); }, [dev.login]);

  const region = ranking.rankRegion.get(dev.login) ?? 0;
  const regionTotal = ranking.regionSize.get(dev.region) ?? 0;
  const overall = ranking.rankAll.get(dev.login) ?? 0;
  const blog = webLink(dev.blog);
  const joined = dev.joined?.slice(0, 4);
  const badges = badgesFor(dev, ranking);

  const canShare = typeof navigator.share === "function";
  async function share() {
    if (canShare) {
      try { await navigator.share({ title: `${dev.name || dev.login} on devatlas`, url: location.href }); return; }
      catch (e) { if ((e as DOMException).name === "AbortError") return; /* else fall through to copy */ }
    }
    try { await navigator.clipboard.writeText(location.href); setCopied("copied"); }
    catch { setCopied("failed"); }
  }

  // phones: swipe left/right for next/previous, pull down from the top to dismiss
  const onTouchStart = (e: TouchEvent) => { const t = e.touches[0]; if (t) touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e: TouchEvent) => {
    const s = touch.current, t = e.changedTouches[0];
    touch.current = null;
    if (!s || !t) return;
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) { if (dx < 0 && hasNext) onNav(1); else if (dx > 0 && hasPrev) onNav(-1); }
    else if (dy > 90 && Math.abs(dx) < 50 && (ref.current?.scrollTop ?? 1) === 0) onClose();
  };

  return (
    <dialog
      ref={ref}
      className="card"
      aria-labelledby="card-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && hasPrev) onNav(-1);
        if (e.key === "ArrowRight" && hasNext) onNav(1);
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <span className="grab" aria-hidden />
      <div className="top" tabIndex={-1}>
        <Avatar dev={dev} large podium={overall > 0 && overall <= 3} />
        <div>
          <h3 id="card-title">{dev.name || dev.login}</h3>
          <div className="handle">@{dev.login} · {dev.city}, {dev.region}</div>
        </div>
        <button type="button" className="close" onClick={onClose} aria-label="Close" title="Close (Esc)"><X size={20} /></button>
      </div>

      {dev.bio && <p className="bio">{dev.bio}</p>}

      {badges.length > 0 && (
        <div className="badges" aria-label="highlights">
          {badges.map((b) => { const Icon = BADGE_ICON[b.icon]; return <span key={b.key} data-b={b.icon}><Icon size={13} aria-hidden />{b.label}</span>; })}
        </div>
      )}

      <div className="tiles">
        <div className="tile"><b>{dev.followers.toLocaleString()}</b><span>followers</span></div>
        <div className="tile"><b>{dev.repos.toLocaleString()}</b><span>repos</span></div>
        {dev.stars != null && <div className="tile"><b>{dev.stars.toLocaleString()}</b><span>stars</span></div>}
        {joined && <div className="tile"><b>{joined}</b><span>joined</span></div>}
      </div>

      <div className="ranks">
        {region > 0 && <RankLine icon={MapPin} label={dev.region} rank={region} total={regionTotal} />}
        {overall > 0 && <RankLine icon={Globe} label="Ghana" rank={overall} total={ranking.all.length} />}
      </div>

      {!!dev.langs?.length && (
        <div className="chips" aria-label="top languages">
          {dev.langs.map((l) => <span key={l}><CodeXml size={13} aria-hidden />{l}</span>)}
        </div>
      )}

      {(dev.company || blog || dev.location || dev.manual) && (
        <div className="facts">
          {dev.manual && <span title="They told us where they are; it isn’t read from their GitHub profile"><UserCheck size={14} aria-hidden />Location added by the developer</span>}
          {dev.company && <span><Building2 size={14} aria-hidden />{dev.company}</span>}
          {dev.location && <span><MapPin size={14} aria-hidden />{dev.location}</span>}
          {blog && <a href={blog.href} target="_blank" rel="noopener noreferrer"><Link2 size={14} aria-hidden />{blog.label}</a>}
        </div>
      )}

      <div className="actions">
        <a className="btn primary" href={githubUrl(dev)} target="_blank" rel="noopener noreferrer">
          <GithubMark size={16} />Open on GitHub<ArrowUpRight size={15} aria-hidden />
        </a>
        <button type="button" className="btn" onClick={share} aria-label={canShare ? "Share" : "Copy link"} title={canShare ? "Share" : "Copy link"}>
          {copied === "copied" ? <><Check size={16} />Copied</> : copied === "failed" ? "Copy failed" : <><Share2 size={16} />{canShare ? "Share" : "Copy link"}</>}
        </button>
      </div>
      {position && position.total > 1 && (
        <div className="pager">
          <button type="button" className="btn" disabled={!hasPrev} onClick={() => onNav(-1)} aria-label="Previous developer"><ChevronLeft size={16} />prev</button>
          <span>{position.index} / {position.total}</span>
          <button type="button" className="btn" disabled={!hasNext} onClick={() => onNav(1)} aria-label="Next developer">next<ChevronRight size={16} /></button>
        </div>
      )}
    </dialog>
  );
}
