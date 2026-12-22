export interface Dev {
  /** numeric GitHub id (indexer v0.5+) — lets avatars load without a redirect */
  id?: number;
  login: string;
  name: string;
  bio: string;
  city: string;
  region: string;
  followers: number;
  repos: number;
  url: string;
  /** raw free-text GitHub location (added by indexer v0.3+) */
  location?: string;
  /** enrichment fields (indexer v0.4+) — older datasets simply don't have them */
  stars?: number;
  joined?: string;
  /** location was submitted by the developer (“Add me”), not read from their profile */
  manual?: boolean;
  /** latest push to one of their own repos, YYYY-MM-DD (indexer v0.5+) */
  pushed?: string;
  langs?: string[];
  company?: string;
  blog?: string;
}

export interface RegionBlock { name: string; count: number; devs: Dev[] }
export interface Dataset { country: string; updated: string; regions: RegionBlock[] }

export const THEMES = ["paper", "archive", "night", "blue", "pink"] as const;
export type Theme = (typeof THEMES)[number];

/** Country-wide numbers from GitHub’s open Innovation Graph (data/context.json). */
export interface Context {
  source: string;
  url: string;
  economy: string;
  latest: { year: number; quarter: number };
  developers: { y: number; q: number; v: number }[];
  gitPushes: { latest: number; yearAgo: number | null };
  repositories: { latest: number; yearAgo: number | null };
  organizations: { latest: number; yearAgo: number | null };
  languages: { name: string; type: string; developers: number }[];
  collaborators: { code: string; weight: number }[];
}
