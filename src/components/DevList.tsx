import { useState } from "react";
import { GitBranch, MapPin, UserCheck, Users } from "lucide-react";
import type { Dev } from "../types";
import { Avatar } from "./Avatar";

const PAGE = 40;

interface Props { devs: Dev[]; showRegion: boolean; onOpen: (login: string) => void }

/** Remount with a new `key` when the list changes so pagination resets. */
export function DevList({ devs, showRegion, onOpen }: Props) {
  const [shown, setShown] = useState(PAGE);
  const left = devs.length - shown;
  return (
    <div>
      {devs.slice(0, shown).map((d, i) => (
        <button type="button" className="row" key={d.login} onClick={() => onOpen(d.login)} aria-label={`Open ${d.login}’s card`}>
          <span className="rank">{String(i + 1).padStart(2, "0")}</span>
          <Avatar dev={d} size={44} podium={i < 3} />
          <span className="who">
            <span className="login">{d.login}</span>{d.manual && <UserCheck size={14} className="self" aria-label="location added by the developer" />}
            {d.name && d.name.toLowerCase() !== d.login.toLowerCase() && <span className="name">{d.name}</span>}
            {d.bio && <span className="bio">{d.bio}</span>}
          </span>
          <span className="stat">
            <span title="followers"><Users size={13} strokeWidth={2} aria-hidden /><b>{d.followers.toLocaleString()}</b></span>
            <span title="repositories"><GitBranch size={13} strokeWidth={2} aria-hidden />{d.repos.toLocaleString()}</span>
            <span title="location"><MapPin size={13} strokeWidth={2} aria-hidden />{d.city}{showRegion ? `, ${d.region}` : ""}</span>
          </span>
        </button>
      ))}
      {left > 0 && (
        <button type="button" className="more" onClick={() => setShown((n) => n + PAGE)}>
          show {Math.min(PAGE, left)} more · {left} left
        </button>
      )}
    </div>
  );
}
