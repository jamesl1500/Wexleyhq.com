import type { MetadataRoute } from "next";
import { site } from "@/lib/marketing/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.name,
    icons: [192, 512].map((size) => ({
      src: `/favicons/android-chrome-${size}x${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
    theme_color: "#fafaf9",
    background_color: "#fafaf9",
    display: "standalone",
  };
}
