import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { fixture } from "./fixture";

beforeEach(() => {
  location.hash = "";
  vi.stubGlobal("fetch", vi.fn(async (u: string) => (String(u).includes("context.json") ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => fixture })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("opening a page (#about) scrolls its content into view — it renders below the hero", async () => {
  const seen: string[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) { seen.push(this.id); });
  location.hash = "#about";
  render(<App />);
  await waitFor(() => expect(document.querySelector("#region .about")).toBeTruthy());
  await waitFor(() => expect(seen).toContain("region"));
});

it("typing in the search box on a page shows results instead of silently doing nothing", async () => {
  location.hash = "#method";
  render(<App />);
  await waitFor(() => expect(document.querySelector("#region .about")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("filter developers"), { target: { value: "accra" } });
  await waitFor(() => expect(document.querySelector("#region .about")).toBeNull());
  expect(document.querySelectorAll(".row")).toHaveLength(3);                 // ama, kojo, esi — “accra” also matches their region, Greater Accra
});

it("the nav’s page links open real pages with a way back, and mark the current one", async () => {
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  const link = document.querySelector('header nav a[href="#dataset"]')!;
  fireEvent.click(link);
  await waitFor(() => expect(document.querySelector("#region .about")).toBeTruthy());
  expect(screen.getByText("back to the atlas")).toBeTruthy();
  await waitFor(() => expect(document.querySelector('header nav a[href="#dataset"]')!.getAttribute("aria-current")).toBe("page"));
});
