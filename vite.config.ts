/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// `vite build`                  → dist/           the real site (dataset fetched at runtime)
// `vite build --mode artifact`  → dist-artifact/  one self-contained index.html with the
//                                                 dataset inlined, for sandboxed hosts
export default defineConfig(({ mode }) => {
  const artifact = mode === "artifact";
  return {
    base: artifact ? "./" : "/",
    plugins: [react(), ...(artifact ? [viteSingleFile()] : [])],
    build: { outDir: artifact ? "dist-artifact" : "dist", target: "es2022" },
    test: { environment: "jsdom", setupFiles: ["src/test-setup.ts"], globals: false },
  };
});
