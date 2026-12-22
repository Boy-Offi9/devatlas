import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => { if (typeof window !== "undefined") cleanup(); });

// DOM stubs only apply in the browser-like environment (scripts/*.test.mjs run under plain Node)
if (typeof window !== "undefined") {
  // jsdom has no <dialog> modal support or canvas; stub just enough for components to mount
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
  Element.prototype.scrollIntoView ??= () => {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as typeof window.matchMedia;
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}
