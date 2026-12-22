import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { fixture } from "./fixture";

beforeEach(() => {
  location.hash = "";
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => fixture })));
});
afterEach(() => vi.unstubAllGlobals());

const row = (login: string) => screen.getByRole("button", { name: `Open ${login}’s card` });

it("lists everyone ranked, then opens a stat card on tap", async () => {
  render(<App />);
  await waitFor(() => expect(screen.getByText("All of Ghana")).toBeTruthy());
  expect(document.querySelectorAll(".row")).toHaveLength(5);

  fireEvent.click(row("ama"));
  const card = await screen.findByRole("dialog", { hidden: true });
  const c = within(card);
  expect(c.getByText("AMA")).toBeTruthy();                       // name
  expect(c.getByText("500")).toBeTruthy();                       // followers tile
  expect(c.getByText("1,200")).toBeTruthy();                     // enrichment: stars
  expect(c.getByText("2015")).toBeTruthy();                      // enrichment: joined
  expect(c.getByText("Go")).toBeTruthy();                        // enrichment: languages
  expect(c.getAllByText("#1", { selector: "b" })).toHaveLength(2);   // #1 in region and #1 in Ghana
  expect(c.getByText(/top 20%/)).toBeTruthy();                       // percentile (1 of 5)
  expect(c.getByText("kofi.dev/blog")).toBeTruthy();
  expect(location.hash).toBe("#dev-ama");
  const gh = c.getByText(/Open on GitHub/) as HTMLAnchorElement;
  expect(gh.href).toBe("https://github.com/ama");
  expect(gh.rel).toContain("noopener");
});

it("hides enrichment tiles an older dataset doesn’t have, and steps with ← →", async () => {
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  fireEvent.click(row("kojo"));
  const card = await screen.findByRole("dialog", { hidden: true });
  expect(within(card).queryByText("stars")).toBeNull();
  expect(within(card).queryByText("joined")).toBeNull();
  expect(within(card).getByText("90")).toBeTruthy();

  fireEvent.click(within(card).getByLabelText("Next developer"));    // list order: ama yaw kojo esi abena
  await waitFor(() => expect(location.hash).toBe("#dev-esi"));
  expect(within(card).getByText("ESI")).toBeTruthy();
  fireEvent.click(within(card).getByLabelText("Previous developer"));
  await waitFor(() => expect(location.hash).toBe("#dev-kojo"));
});

it("closes back to the list and a deep link opens the card directly", async () => {
  location.hash = "#dev-yaw";
  render(<App />);
  const card = await screen.findByRole("dialog", { hidden: true });
  expect(within(card).getByText("YAW")).toBeTruthy();
  fireEvent.click(within(card).getByLabelText("Close"));
  await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  expect(location.hash).toBe("#all");
});

it("filters by query and by region", async () => {
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  fireEvent.change(screen.getByLabelText("filter developers"), { target: { value: "ghana followers>100" } });
  expect(document.querySelectorAll(".row")).toHaveLength(2);     // ama, yaw
  fireEvent.change(screen.getByLabelText("filter developers"), { target: { value: "" } });
  const chip = [...document.querySelectorAll<HTMLButtonElement>(".regions button")].find((b) => b.textContent?.startsWith("Bono East"))!;
  await act(async () => { fireEvent.click(chip); });
  await waitFor(() => expect(screen.getByRole("heading", { name: "Bono East" })).toBeTruthy());
  expect(document.querySelectorAll(".row")).toHaveLength(2);
});
