import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { Avatar } from "./components/Avatar";
import { ContextPanel } from "./components/ContextPanel";
import { fixture } from "./fixture";
import { isContext } from "./lib/data";
import type { Context } from "./types";

/** real Ghana numbers from GitHub's Innovation Graph (Q2 2026), trimmed */
export const ctx: Context = {
  source: "GitHub Innovation Graph", url: "https://innovationgraph.github.com/economies/gh", economy: "GH",
  latest: { year: 2026, quarter: 2 },
  developers: [{ y: 2020, q: 1, v: 42569 }, { y: 2025, q: 2, v: 244370 }, { y: 2026, q: 2, v: 367218 }],
  gitPushes: { latest: 688524, yearAgo: 354249 },
  repositories: { latest: 789110, yearAgo: 601220 },
  organizations: { latest: 16520, yearAgo: 13019 },
  languages: [{ name: "HTML", type: "markup", developers: 15129 }, { name: "JavaScript", type: "programming", developers: 13342 }],
  collaborators: [{ code: "US", weight: 3805 }, { code: "NG", weight: 2182 }],
};

afterEach(() => vi.unstubAllGlobals());

it("validates context data before trusting it", () => {
  expect(isContext(ctx)).toBe(true);
  expect(isContext(fixture)).toBe(false);          // a dataset is not a context
  expect(isContext(null)).toBe(false);
  expect(isContext({ ...ctx, developers: [] })).toBe(false);
});

it("shows national numbers, growth, and an honest coverage statement", () => {
  render(<ContextPanel ctx={ctx} indexed={673} />);
  expect(screen.getByText("367,218")).toBeTruthy();
  expect(screen.getByText("+50% yr/yr")).toBeTruthy();                       // 367,218 vs 244,370 a year earlier
  expect(screen.getByText("+94% yr/yr")).toBeTruthy();                       // pushes 688,524 vs 354,249
  expect(screen.getByText(/8\.6×/)).toBeTruthy();                            // growth since 2020 Q1
  expect(screen.getByText("0.18%")).toBeTruthy();                            // 673 of 367,218
  expect(screen.getByText(/not a census/)).toBeTruthy();
  expect(screen.getByText("United States")).toBeTruthy();                    // ISO code → country name
  const link = screen.getByRole("link", { name: /Innovation Graph/ }) as HTMLAnchorElement;
  expect(link.href).toBe(ctx.url); expect(link.rel).toContain("noopener");
});

it("walks the avatar fallback chain: id url → login url → initials", () => {
  const { container } = render(<Avatar dev={{ login: "octocat", name: "The Octocat", id: 583231 }} size={44} />);
  const img = () => container.querySelector("img");
  expect(img()?.getAttribute("src")).toBe("https://avatars.githubusercontent.com/u/583231?v=4&s=88");
  expect(img()?.getAttribute("referrerpolicy")).toBe("no-referrer");
  fireEvent.error(img()!);
  expect(img()?.getAttribute("src")).toBe("https://github.com/octocat.png?size=88");
  fireEvent.error(img()!);
  expect(img()).toBeNull();                                                  // out of sources
  expect(container.querySelector(".avatar")?.getAttribute("data-state")).toBe("broken");
  expect(container.querySelector(".ini")?.textContent).toBe("TO");           // initials stay as the safety net
});

it("marks a loaded avatar as ok", () => {
  const { container } = render(<Avatar dev={{ login: "ama", name: "Ama" }} />);
  fireEvent.load(container.querySelector("img")!);
  expect(container.querySelector(".avatar")?.getAttribute("data-state")).toBe("ok");
});

const mockFetch = (withContext: boolean) => vi.stubGlobal("fetch", vi.fn(async (u: string) =>
  String(u).includes("context.json")
    ? withContext ? { ok: true, json: async () => ctx } : { ok: false, json: async () => ({}) }
    : { ok: true, json: async () => fixture }));
beforeEach(() => { location.hash = ""; });

it("offers a ‘Ghana on GitHub’ tab only when context data exists, and switches to it", async () => {
  mockFetch(true);
  render(<App />);
  await waitFor(() => expect(screen.getByRole("tab", { name: "Ghana on GitHub" })).toBeTruthy());
  expect(screen.getByRole("tab", { name: "Our index" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Ghana on GitHub" }));
  const panel = await screen.findByRole("tabpanel");
  expect(within(panel).getByText("367,218")).toBeTruthy();
  expect(within(panel).getByText(/5 profiles/)).toBeTruthy();                // the fixture indexes 5
});

it("works without context data — no tab, no crash", async () => {
  mockFetch(false);
  render(<App />);
  await waitFor(() => expect(screen.getByText("All of Ghana")).toBeTruthy());
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.getByText(/of indexed developers are in Greater Accra/)).toBeTruthy();   // our-index insights still show
});

it("shows a region panel with its share and rank", async () => {
  mockFetch(false);
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  const chip = [...document.querySelectorAll<HTMLButtonElement>(".regions button")].find((b) => b.textContent?.startsWith("Bono East"))!;
  fireEvent.click(chip);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Bono East" })).toBeTruthy());
  const panel = document.querySelector(".region-insights") as HTMLElement;
  expect(within(panel).getByText("40%")).toBeTruthy();                       // 2 of 5 indexed developers
  expect(within(panel).getByText("310")).toBeTruthy();                       // 300 + 10 followers
});
