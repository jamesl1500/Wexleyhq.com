import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { features } from "@/lib/marketing/content/features";
import { guides } from "@/lib/marketing/content/guides";
import { plans } from "@/lib/marketing/content/pricing";
import { solutions } from "@/lib/marketing/content/solutions";
import { legal, legalLinks } from "@/lib/marketing/legal";
import { absoluteUrl } from "@/lib/marketing/site";
import { createAdminClient } from "@/lib/supabase/admin";

type Entry = MetadataRoute.Sitemap[number];

const page = (path: string, priority: number, changeFrequency: Entry["changeFrequency"] = "monthly"): Entry => ({
  url: absoluteUrl(path),
  changeFrequency,
  priority,
});

/** Public careers pages and open jobs, so customers' roles get indexed too. */
async function careersEntries(): Promise<Entry[]> {
  "use cache";
  cacheLife("hours");
  try {
    const { data } = await createAdminClient()
      .from("jobs")
      .select("slug, published_at, organizations!inner(slug)")
      .eq("status", "open")
      .limit(5000);
    if (!data) return [];
    const orgs = new Set<string>();
    const entries: Entry[] = [];
    for (const job of data) {
      const org = job.organizations.slug;
      orgs.add(org);
      entries.push({
        url: absoluteUrl(`/jobs/${org}/${job.slug}`),
        lastModified: job.published_at ?? undefined,
        changeFrequency: "weekly",
        priority: 0.5,
      });
    }
    return [...[...orgs].map((org) => page(`/jobs/${org}`, 0.5, "daily")), ...entries];
  } catch (error) {
    console.error("sitemap: could not load jobs", error);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    page("/", 1, "weekly"),
    page("/product", 0.9),
    ...features.map((f) => page(`/product/${f.slug}`, 0.9)),
    ...solutions.map((s) => page(`/solutions/${s.slug}`, 0.8)),
    page("/pricing", 0.9),
    ...plans.map((p) => page(`/pricing/${p.id}`, 0.8)),
    page("/demo", 0.8),
    page("/signup", 0.8),
    page("/security", 0.6),
    page("/responsible-ai", 0.7),
    page("/about", 0.5),
    ...(legal.published ? legalLinks.map((link) => page(link.href, 0.2, "yearly")) : []),
    page("/guides", 0.7, "weekly"),
    ...guides.map((g) => ({ ...page(`/guides/${g.slug}`, 0.7), lastModified: g.updated })),
    ...(await careersEntries()),
  ];
}
