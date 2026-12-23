import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "static-client",
  publicDir: "../public",
  base: "./",
  plugins: [react()],
  build: { outDir: "../out", emptyOutDir: true },
});

