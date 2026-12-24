import type { Dev } from "../types";

/** Avatar CDN by numeric id first; github.com/<login>.png is the 302 fallback (old datasets lack ids, renames break the login URL). */
export function avatarSources(dev: Pick<Dev, "login" | "id">, px: number): string[] {
  const byLogin = `https://github.com/${encodeURIComponent(dev.login)}.png?size=${px}`;
  return dev.id ? [`https://avatars.githubusercontent.com/u/${dev.id}?v=4&s=${px}`, byLogin] : [byLogin];
}
