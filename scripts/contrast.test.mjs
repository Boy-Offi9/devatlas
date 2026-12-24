// @vitest-environment node
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

// WCAG: the gold "#1" badge is 11.5px text, so it needs 4.5:1 on every theme. (#b8860b is only 2.5–2.7:1 on the light ones.)
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const mix = (fg, bg, p) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(fg.slice(i, i + 2), 16) * p + parseInt(bg.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, "0")).join("");

function themeVars(name) {                       // value of a custom property inside a theme's block
  const sel = name === "paper" ? /:root, \[data-theme="paper"\] \{([^}]*)\}/ : new RegExp(`\\[data-theme="${name}"\\] \\{([^}]*)\\}`);
  const block = css.match(sel)?.[1] ?? "";
  return (v) => block.match(new RegExp(`--${v}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
}

it.each(["paper", "archive", "night", "blue", "pink"])("trophy badge is readable on the %s theme", (theme) => {
  const v = themeVars(theme);
  const gold = v("gold"), paper = v("paper");
  expect(gold, "--gold defined").toBeTruthy(); expect(paper).toBeTruthy();
  expect(ratio(gold, mix(gold, paper, 0.12))).toBeGreaterThanOrEqual(4.5);   // badge background is a 12% tint of the gold
});
it("the badge uses the themed colour, not a hard-coded one", () => {
  expect(css).not.toMatch(/data-b="trophy"\][^}]*#[0-9a-fA-F]{6}/);
});
