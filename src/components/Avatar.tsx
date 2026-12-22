import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Dev } from "../types";
import { NO_REMOTE } from "../lib/data";
import { avatarSources } from "../lib/avatar";

/** stable 0–359 hue per login, so everyone keeps the same colour everywhere */
export function hueOf(login: string): number {
  let h = 0;
  for (const c of login.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}

export function initialsOf(d: Pick<Dev, "name" | "login">): string {
  const words = (d.name || d.login).split(/[\s._-]+/).filter(Boolean);
  return (words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [words[0]?.slice(0, 2) ?? "?"]).join("").toUpperCase();
}

interface Props {
  dev: Pick<Dev, "login" | "name" | "id">;
  /** px; omit to use the stylesheet size (.lg for the card) */
  size?: number;
  large?: boolean;
  /** ring the top of a list */
  podium?: boolean;
}

/** GitHub photo when it can load; otherwise (or while loading) a coloured initials
 *  badge. The artifact build never requests remote images, so it always shows initials. */
export function Avatar({ dev, size, large = false, podium = false }: Props) {
  const [state, setState] = useState<"loading" | "ok" | "broken">(NO_REMOTE ? "broken" : "loading");
  const [attempt, setAttempt] = useState(0);            // index into avatarSources()
  const img = useRef<HTMLImageElement>(null);

  useEffect(() => { setState(NO_REMOTE ? "broken" : "loading"); setAttempt(0); }, [dev.login, dev.id]);
  useEffect(() => {        // a cached image can finish before React attaches onLoad
    const i = img.current;
    if (i?.complete && i.naturalWidth > 0) setState("ok");
  }, [dev.login, attempt]);

  const sources = avatarSources(dev, Math.min(460, Math.round((size ?? 68) * 2)));
  const fail = () => (attempt + 1 < sources.length ? (setAttempt(attempt + 1), setState("loading")) : setState("broken"));
  return (
    <span
      className={`avatar${large ? " lg" : ""}${podium ? " podium" : ""}`}
      data-state={state}
      style={{ "--h": hueOf(dev.login), ...(size ? { "--sz": `${size}px` } : {}) } as CSSProperties}
    >
      <span className="ini" aria-hidden>{initialsOf(dev)}</span>
      {state !== "broken" && (
        <img
          ref={img} alt="" loading="lazy" decoding="async"
          key={attempt} src={sources[attempt]} referrerPolicy="no-referrer"
          onLoad={() => setState("ok")} onError={fail}
        />
      )}
    </span>
  );
}
