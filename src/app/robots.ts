import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/marketing/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/account", "/login"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
