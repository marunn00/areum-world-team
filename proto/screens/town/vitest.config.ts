import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { fs: { allow: [path.resolve(__dirname, "../..")] } },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
