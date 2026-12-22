import { THEMES, type Theme } from "../types";

const KEY = "devatlas-theme";
export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);

/** ?theme= → saved choice → the viewer's light/dark setting */
export function initialTheme(): Theme {
  try {
    const q = new URLSearchParams(location.search).get("theme");
    if (isTheme(q)) return q;
    const saved = localStorage.getItem(KEY);
    if (isTheme(saved)) return saved;
  } catch { /* storage can be unavailable (sandboxed frames) */ }
  return matchMedia?.("(prefers-color-scheme: dark)").matches ? "night" : "paper";
}

export function saveTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
}
