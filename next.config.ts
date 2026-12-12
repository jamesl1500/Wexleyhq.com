import type { NextConfig } from "next";

/** Workspace logos and cover photos are served from Supabase Storage's public bucket. */
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/org-branding/**" }]
      : [],
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // The early-access form became real self-serve sign-up. Query strings (?plan=) carry over.
    return [{ source: "/get-started", destination: "/signup", permanent: true }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
