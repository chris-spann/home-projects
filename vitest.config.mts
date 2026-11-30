import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "src/test/server-only-stub.ts"),
    },
  },
  test: {
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      // Agent worktrees live under .claude/worktrees/ and contain full copies
      // of the source tree. Without this, every suite runs once per worktree
      // and the reported test count is silently multiplied.
      "**/.claude/**",
      "**/.sst/**",
      "**/.open-next/**",
    ],
  },
});
