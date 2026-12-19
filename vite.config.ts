import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Loading the fallback inside a browser Worker must not trigger a first-use
  // dependency re-optimization/full-page reload that discards unsaved image input.
  optimizeDeps: { include: ['react-advanced-cropper'], exclude: ['@jsquash/webp'] },
  plugins: [react(), cloudflare({ persistState: process.env.OBOROZUKI_TEST_STATE ? { path: process.env.OBOROZUKI_TEST_STATE } : true })],
});
