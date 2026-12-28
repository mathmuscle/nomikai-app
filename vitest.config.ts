import { defineConfig } from "vitest/config";

// Unit tests cover the pure logic, so they run in Node without the Cloudflare plugin.
export default defineConfig({ test: { include: ["{shared,src}/**/*.test.ts"] } });
