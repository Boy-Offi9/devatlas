import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { createGlobe } from "./globe/engine";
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

it("the nav’s page links open real pages with a way back", async () => {
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  fireEvent.click(document.querySelector('header nav a[href="#dataset"]')!);
  await waitFor(() => expect(document.querySelector("#region .about")).toBeTruthy());
  expect(screen.getByText("back to the atlas")).toBeTruthy();
});

// ---- the globe must never trap a scrolling finger (CSS side: scripts/styles.test.mjs) ----
function drag(canvas: HTMLElement, pointerType: string, dx: number, dy: number) {
  const ev = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), { pointerId: 1, pointerType }));
  ev("pointerdown", 100, 100); ev("pointermove", 100 + dx, 100 + dy); ev("pointerup", 100 + dx, 100 + dy);
}

it("a touch drag rotates the globe but only mouse/pen drags tilt it", () => {
  const canvas = document.createElement("canvas");
  canvas.setPointerCapture = () => {};                  // jsdom can’t track real pointers
  document.body.appendChild(canvas);
  const g = createGlobe(canvas);
  const tilt0 = g._state.tilt;
  drag(canvas, "touch", 60, 120);
  expect(g._state.rot).toBeCloseTo(0.6, 5);            // horizontal part rotates
  expect(g._state.tilt).toBe(tilt0);                    // vertical part is left to the page
  drag(canvas, "mouse", 0, 120);
  expect(g._state.tilt).toBeGreaterThan(tilt0);         // a mouse can tilt
  g.destroy();
});
