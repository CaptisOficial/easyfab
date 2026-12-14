import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const [k, v] of Object.entries(env)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "next/server": path.resolve(__dirname, "node_modules/next/server.js"),
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      fileParallelism: false,
      server: {
        deps: {
          inline: ["next-auth", "@auth/core"],
        },
      },
      include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    },
  };
});
