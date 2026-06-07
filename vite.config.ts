import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));
const srcDir = resolve(rootDir, "src");

export default defineConfig({
  plugins: [react()],
  root: srcDir,
  publicDir: resolve(rootDir, "public"),
  build: {
    outDir: resolve(rootDir, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        "side-panel/index": resolve(srcDir, "side-panel/index.html"),
        "permission/index": resolve(srcDir, "permission/index.html"),
        background: resolve(srcDir, "background.ts"),
        "content-script": resolve(srcDir, "content-script.ts"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
