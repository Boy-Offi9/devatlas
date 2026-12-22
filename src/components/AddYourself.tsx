import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, CheckCircle2, Info, LoaderCircle, UserMinus, X } from "lucide-react";
import type { Dev } from "../types";
import { REGIONS, checkGithubUser, cleanCity, issueUrl, normalizeLogin, removeUrl, type GhCheck } from "../lib/submit";
import { Avatar } from "./Avatar";
import { GithubMark } from "./GithubMark";

interface Props {
  /** everyone already listed, by lower-cased login */
  known: Map<string, Dev>;
  /** cities already in the dataset, with their region — for suggestions and auto-picking the region */
  cities: { city: string; region: string }[];
  onClose: () => void;
  onOpenDev: (login: string) => void;
}

const DEBOUNCE_MS = 400;

export function AddYourself({ known, cities, onClose, onOpenDev }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [consent, setConsent] = useState(false);
  const [check, setCheck] = useState<GhCheck | "checking" | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);

  const login = normalizeLogin(username);
  const cleanedCity = cleanCity(city);
  const listed = login ? known.get(login.toLowerCase()) : undefined;

  // quick "does this account exist?" feedback; the workflow re-checks, so a failure here never blocks
  useEffect(() => {
    setCheck(null);
    if (!login) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setCheck("checking");
      checkGithubUser(login, ctrl.signal).then((r) => { if (!ctrl.signal.aborted) setCheck(r); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [login]);

  const regionOfCity = useMemo(() => new Map(cities.map((c) => [c.city.toLowerCase(), c.region])), [cities]);
  const uniqueCities = useMemo(() => [...new Set(cities.map((c) => c.city))].sort(), [cities]);
  function onCity(v: string) {
    setCity(v);
    const r = regionOfCity.get(v.trim().toLowerCase());
    if (r) setRegion(r);                       // a known town → its region
  }

  const blocked = typeof check === "object" && check && (check.state === "missing" || check.state === "not-user");
  const ready = !!login && !!cleanedCity && !!region && consent && !blocked;
  const href = ready ? issueUrl({ username: login!, city: cleanedCity!, region }) : null;

  return (
    <dialog
      ref={ref} className="card form" aria-labelledby={`${uid}-title`}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <span className="grab" aria-hidden />
      <div className="top" tabIndex={-1}>
        <div>
          <h3 id={`${uid}-title`}>Add yourself</h3>
          <div className="handle">not on the list, or listed under the wrong place?</div>
        </div>
        <button type="button" className="close" onClick={onClose} aria-label="Close" title="Close (Esc)"><X size={20} /></button>
      </div>

      <p className="bio">devatlas finds people from the location on their GitHub profile. Tell us where you are and you’ll be listed there, whatever your profile says.</p>

      <div className="fields">
        <div className="field">
          <label htmlFor={`${uid}-u`}>GitHub username</label>
          <input id={`${uid}-u`} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="octocat or github.com/octocat" autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <div className="status" aria-live="polite">
            {username && !login && <span className="bad"><AlertCircle size={14} aria-hidden />That doesn’t look like a GitHub username.</span>}
            {check === "checking" && <span><LoaderCircle size={14} className="spin" aria-hidden />Checking GitHub…</span>}
            {typeof check === "object" && check?.state === "missing" && <span className="bad"><AlertCircle size={14} aria-hidden />GitHub has no account called “{login}”.</span>}
            {typeof check === "object" && check?.state === "not-user" && <span className="bad"><AlertCircle size={14} aria-hidden />That’s an organization — please use a personal account.</span>}
            {typeof check === "object" && check?.state === "ok" && (
              <span className="ok preview">
                <Avatar dev={{ login: check.login, name: check.name, id: check.id }} size={22} />
                <span><b>{check.name || check.login}</b> · @{check.login} · {check.followers.toLocaleString()} followers</span>
              </span>
            )}
          </div>
        </div>

        {listed && (
          <p className="note">
            <Info size={15} aria-hidden />
            <span>
              You’re already listed under <b>{listed.city}, {listed.region}</b>{listed.manual ? " (self-added)" : " (found from your profile)"}.{" "}
              <button type="button" className="linklike" onClick={() => onOpenDev(listed.login)}>See your card</button>.
              Submitting this form replaces it with the place you choose below.
            </span>
          </p>
        )}

        <div className="field">
          <label htmlFor={`${uid}-c`}>City or town</label>
          <input id={`${uid}-c`} list={`${uid}-cities`} value={city} onChange={(e) => onCity(e.target.value)} placeholder="Techiman" autoComplete="off" />
          <datalist id={`${uid}-cities`}>{uniqueCities.map((c) => <option key={c} value={c} />)}</datalist>
          {city && !cleanedCity && <div className="status"><span className="bad"><AlertCircle size={14} aria-hidden />Letters only, up to 60 characters.</span></div>}
        </div>

        <div className="field">
          <label htmlFor={`${uid}-r`}>Region</label>
          <select id={`${uid}-r`} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">Choose a region…</option>
            {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>I’m happy for my public GitHub profile (name, bio, followers, repositories) to be shown on devatlas. I can opt out any time.</span>
        </label>
      </div>

      <ol className="steps">
        <li>GitHub opens with your answers filled in.</li>
        <li>Press <b>Submit new issue</b> while signed in as <b>{login ?? "that account"}</b> — that’s how we know it’s really you.</li>
        <li>A bot adds you within minutes; you appear after the next deploy.</li>
      </ol>

      <div className="actions">
        {href ? (
          <a className="btn primary" href={href} target="_blank" rel="noopener noreferrer"><GithubMark size={16} />Continue on GitHub<ArrowUpRight size={15} aria-hidden /></a>
        ) : (
          <button type="button" className="btn primary" disabled><GithubMark size={16} />Continue on GitHub</button>
        )}
        {ready && <span className="ready"><CheckCircle2 size={15} aria-hidden />ready</span>}
      </div>
      <div className="pager foot">
        <a className="linklike" href={removeUrl(login)} target="_blank" rel="noopener noreferrer"><UserMinus size={14} aria-hidden />Want to be removed instead?</a>
      </div>
    </dialog>
  );
}
