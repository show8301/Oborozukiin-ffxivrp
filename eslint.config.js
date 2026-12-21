import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", ".wrangler/", "coverage/", "playwright-report/", "test-results/", "worker-configuration.d.ts", "public/vendor/particles.js/particles-2.0.0.min.js"] },
  js.configs.recommended,
  tseslint.configs.recommended,
);
