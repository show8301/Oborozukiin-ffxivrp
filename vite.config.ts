import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), cloudflare({ persistState: process.env.OBOROZUKI_TEST_STATE ? { path: process.env.OBOROZUKI_TEST_STATE } : true })],
});
