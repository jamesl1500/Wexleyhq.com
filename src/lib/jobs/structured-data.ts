import type { JsonLdObject } from "@/lib/marketing/seo";
import { absoluteUrl } from "@/lib/marketing/site";
import type { PublicJob, PublicOrg } from "./public";

const EMPLOYMENT_TYPES: Record<string, string> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  internship: "INTERN",
  temporary: "TEMPORARY",
};

/** A plain-text excerpt for meta descriptions. */
export function excerpt(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

/**
 * schema.org JobPosting for Google for Jobs.
 * https://developers.google.com/search/docs/appearance/structured-data/job-posting
 */
export function jobPostingLd(job: PublicJob, org: PublicOrg): JsonLdObject {
  const remote = job.remote_type === "remote";
  // Hidden salaries stay out of the structured data too.
  const hasSalary = org.showSalary && (job.salary_min !== null || job.salary_max !== null);

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description
      ? job.description
          .split(/\n{2,}/)
          .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
          .join("")
      : job.title,
    datePosted: job.published_at ?? undefined,
    url: absoluteUrl(`/jobs/${org.slug}/${job.slug}`),
    directApply: true,
    identifier: { "@type": "PropertyValue", name: org.name, value: job.id },
    hiringOrganization: {
      "@type": "Organization",
      name: org.name,
      sameAs: org.branding.website ?? absoluteUrl(`/jobs/${org.slug}`),
      ...(org.branding.logoUrl ? { logo: org.branding.logoUrl } : {}),
    },
    ...(job.employment_type ? { employmentType: EMPLOYMENT_TYPES[job.employment_type] } : {}),
    ...(remote ? { jobLocationType: "TELECOMMUTE" } : {}),
    ...(job.location
      ? remote
        ? { applicantLocationRequirements: { "@type": "Country", name: job.location } }
        : { jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: job.location } } }
      : {}),
    ...(hasSalary
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: job.salary_currency,
            value: {
              "@type": "QuantitativeValue",
              // Salaries are stored without a pay period; Wexley ranges are annual.
              unitText: "YEAR",
              ...(job.salary_min !== null ? { minValue: job.salary_min } : {}),
              ...(job.salary_max !== null ? { maxValue: job.salary_max } : {}),
            },
          },
        }
      : {}),
  };
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
