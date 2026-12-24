// @vitest-environment node
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

// `touch-action: pan-y` on #globe — `none` turns a swipe starting on the globe into a scroll trap; JS still handles horizontal drags.
it("the globe never blocks touch scrolling", () => {
  const rule = css.match(/#globe\s*\{[^}]*\}/)?.[0] ?? "";
  expect(rule).toMatch(/touch-action:\s*pan-y/);
  expect(rule).not.toMatch(/touch-action:\s*none/);
});
