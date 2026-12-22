// Hash routes use plain ASCII slugs only (#bono-east, #all, #dev-some-login) so they
// survive hosts that only pass simple #names through.
export const slug = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export type Route =
  | { kind: "all" }
  | { kind: "region"; name: string }
  | { kind: "dev"; login: string }
  | { kind: "add" }
  | { kind: "page"; name: string };

const PAGES = new Set(["about", "method", "dataset"]);

export function parseHash(hash: string, regionNames: string[]): Route | null {
  const h = decodeURIComponent(hash.replace(/^#/, "")).toLowerCase();
  if (!h || h === "all") return { kind: "all" };
  if (h === "add-me") return { kind: "add" };
  if (PAGES.has(h)) return { kind: "page", name: h as "about" | "method" | "dataset" };
  if (h.startsWith("dev-") && h.length > 4) return { kind: "dev", login: h.slice(4) };
  const region = regionNames.find((n) => slug(n) === h);
  return region ? { kind: "region", name: region } : null;
}

export const regionHash = (name: string) => "#" + slug(name);
export const devHash = (login: string) => "#dev-" + login.toLowerCase();
