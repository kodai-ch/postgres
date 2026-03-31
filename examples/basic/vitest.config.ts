import { defineConfig } from "vitest/config";
import { postgresTesting } from "@kodai-ch/postgres-testing/vitest-plugin";

export default defineConfig({
  plugins: [postgresTesting({ migrationsPath: "./migrations" })],
  test: {
    environment: "node",
    globals: true,
  },
});
