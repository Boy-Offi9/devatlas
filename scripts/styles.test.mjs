// @vitest-environment node
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

// The globe sits under the hero and covers ~40% of a phone's first screen. With `touch-action: none`
// a swipe that starts on it can't scroll the page — a scroll trap. `pan-y` keeps vertical swipes
// with the browser while JS still handles horizontal drags.
it("the globe never blocks touch scrolling", () => {
  const rule = css.match(/#globe\s*\{[^}]*\}/)?.[0] ?? "";
  expect(rule).toMatch(/touch-action:\s*pan-y/);
  expect(rule).not.toMatch(/touch-action:\s*none/);
});
