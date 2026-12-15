import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

// In development, the SPA calls "/ticket" on its own address and Vite forwards it
// to the API. This way the browser needs no CORS setup.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:8001";

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      "/ticket": { target: apiTarget, changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
  },
});
