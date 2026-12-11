import { afterEach } from "vitest";

// Placeholder values so modules that read env at call time never touch a real project.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
process.env.NEXT_PUBLIC_SITE_URL = "https://wexleyhq.com";

afterEach(async () => {
  // Unmount React trees between component tests (no-op for node tests).
  if (typeof document !== "undefined") {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  }
});
