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
  env: {
    // Analytics runs on the live site only. Set NEXT_PUBLIC_GA_ID to try it elsewhere.
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID ?? (process.env.VERCEL_ENV === "production" ? "G-0RQNMDK700" : ""),
  },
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
