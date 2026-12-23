import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  sourcemap: true,
  clean: true,
  dts: false,
  noExternal: [
    "@devintel/types",
    "@devintel/database",
    "@devintel/prd",
    "@devintel/github",
    "@devintel/alignment",
    "@devintel/ai",
    "@devintel/copilot",
  ],
});
