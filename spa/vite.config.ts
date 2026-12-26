import type { IncomingMessage } from "node:http";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development, the SPA calls the API on its own address and Vite forwards it
// to the API. This way the browser needs no CORS setup.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:8001";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: Object.fromEntries(
      ["/ticket", "/members", "/login", "/logout", "/me", "/config"].map((path) => [
        path,
        {
          target: apiTarget,
          changeOrigin: true,
          // A typed address opens the page, not raw data. nginx does the same in production.
          bypass: (request: IncomingMessage) =>
            request.headers.accept?.includes("text/html") ? "/index.html" : undefined,
        },
      ]),
    ),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
