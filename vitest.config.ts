import { defineConfig } from "vitest/config";

// Unit tests cover the pure room logic, so they run in Node without the Cloudflare plugin.
export default defineConfig({ test: { include: ["shared/**/*.test.ts"] } });
