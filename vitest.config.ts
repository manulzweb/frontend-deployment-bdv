import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Config propia: los tests no cargan el plugin de React Router.
export default defineConfig({
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
  test: {
    include: ["app/**/*.test.ts"],
    environment: "node",
    env: { VITE_API_URL: "http://api.test" },
    restoreMocks: true,
  },
});
