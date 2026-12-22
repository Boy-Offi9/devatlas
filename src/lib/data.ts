import type { Context, Dataset } from "../types";

export const INLINE = import.meta.env.VITE_INLINE_DATA === "1";
export const NO_REMOTE = import.meta.env.VITE_NO_REMOTE === "1";

/** The real site fetches /data/gh.json (so a data refresh never needs a code change);
 *  the single-file artifact build bakes the dataset into the bundle instead. */
export async function loadDataset(): Promise<Dataset> {
  if (INLINE) return (await import("../../data/gh.json")).default as Dataset;
  const url = `${import.meta.env.BASE_URL}data/gh.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return (await res.json()) as Dataset;
}

export function isContext(v: unknown): v is Context {
  const c = v as Partial<Context> | null;
  return !!c && Array.isArray(c.developers) && c.developers.length > 1 && Array.isArray(c.languages)
    && Array.isArray(c.collaborators) && !!c.gitPushes && !!c.latest && typeof c.url === "string";
}

/** Optional: the site works without it, the “Ghana on GitHub” tab just doesn’t appear. */
export async function loadContext(): Promise<Context | null> {
  try {
    const raw = INLINE ? (await import("../../data/context.json")).default : await (await fetch(`${import.meta.env.BASE_URL}data/context.json`)).json();
    return isContext(raw) ? raw : null;
  } catch { return null; }
}
