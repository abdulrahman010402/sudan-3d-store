import { defineConfig } from "vitest/config";
import path from "node:path";
const r = (p: string) => path.resolve(__dirname, p);
export default defineConfig({
  resolve: { alias: {
    "@store/shared": r("packages/shared/src/index.ts"),
    "@store/core": r("packages/core/src/index.ts"),
    "@store/database": r("packages/database/src/index.ts"),
  } },
  test: { include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"] },
});
