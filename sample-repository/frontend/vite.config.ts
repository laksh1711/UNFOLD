import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: {
      "/auth": "http://127.0.0.1:8088",
      "/tasks": "http://127.0.0.1:8088",
    },
  },
});
