import type { Dev } from "../types";

/** Where to try loading someone’s picture, best first. With the numeric id we hit the
 *  avatar CDN directly; `github.com/<login>.png` just 302-redirects there, so it’s the
 *  fallback (older datasets have no ids, and a renamed account breaks the login URL). */
export function avatarSources(dev: Pick<Dev, "login" | "id">, px: number): string[] {
  const byLogin = `https://github.com/${encodeURIComponent(dev.login)}.png?size=${px}`;
  return dev.id ? [`https://avatars.githubusercontent.com/u/${dev.id}?v=4&s=${px}`, byLogin] : [byLogin];
}
