import type { Metadata } from "next";
import { absoluteUrl, site } from "./site";

type PageSeo = {
  /** Page title without the "· Wexley" suffix (the root layout template adds it). */
  title: string;
  description: string;
  path: string;
  /** Use for the home page so the title isn't templated. */
  absoluteTitle?: boolean;
  noindex?: boolean;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
};

const ogImage = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Wexley: hiring that starts with a resume, not a form",
};

/** Canonical URL, Open Graph and Twitter tags for a marketing page. */
export function pageMetadata(seo: PageSeo): Metadata {
  const title = seo.absoluteTitle ? { absolute: seo.title } : seo.title;
  const ogTitle = seo.absoluteTitle ? seo.title : `${seo.title} · ${site.name}`;
  return {
    title,
    description: seo.description,
    alternates: { canonical: seo.path },
    robots: seo.noindex ? { index: false, follow: true } : undefined,
    openGraph: {
      type: seo.type ?? "website",
      siteName: site.name,
      title: ogTitle,
      description: seo.description,
      url: absoluteUrl(seo.path),
      locale: "en_US",
      images: [ogImage],
      ...(seo.type === "article"
        ? { publishedTime: seo.publishedTime, modifiedTime: seo.modifiedTime }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: seo.description,
      images: [ogImage.url],
    },
  };
}

// ---------------------------------------------------------------------------
// JSON-LD (schema.org) builders
// ---------------------------------------------------------------------------

export type JsonLdObject = Record<string, unknown>;

export function organizationLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${site.url}/#organization`,
    name: site.name,
    url: site.url,
    logo: absoluteUrl("/icon.svg"),
    email: site.email,
    description: site.description,
  };
}

export function websiteLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${site.url}/#website`,
    name: site.name,
    url: site.url,
    publisher: { "@id": `${site.url}/#organization` },
  };
}

type PricedPlan = {
  id: string;
  name: string;
  blurb: string;
  amounts?: { month: number; year?: number };
};

/** One offer per way of paying, each saying what period its price covers. */
export function planOffers(plan: PricedPlan): JsonLdObject[] {
  if (!plan.amounts) return [];
  const url = absoluteUrl(`/pricing/${plan.id}`);
  const offer = (name: string, price: number, unitCode: "MON" | "ANN"): JsonLdObject => ({
    "@type": "Offer",
    name,
    url,
    price: price.toFixed(2),
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: price.toFixed(2),
      priceCurrency: "USD",
      referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode },
    },
  });
  const { month, year } = plan.amounts;
  if (year === undefined) return [offer(month === 0 ? `${plan.name}, free` : `${plan.name}, monthly`, month, "MON")];
  return [offer(`${plan.name}, billed monthly`, month, "MON"), offer(`${plan.name}, billed annually`, year, "ANN")];
}

/**
 * A plan as a schema.org Product. Null for custom pricing: Google rejects a
 * Product with no offer, review or rating, and we have no price to give.
 */
export function productLd(plan: PricedPlan): JsonLdObject | null {
  const offers = planOffers(plan);
  if (offers.length === 0) return null;
  const url = absoluteUrl(`/pricing/${plan.id}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: `${site.name} ${plan.name}`,
    description: plan.blurb,
    url,
    image: absoluteUrl("/logos/wexley-mark-color-1024.png"),
    brand: { "@type": "Brand", name: site.name },
    offers,
  };
}

export function softwareLd(offers?: JsonLdObject[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: site.name,
    url: site.url,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Applicant tracking system",
    operatingSystem: "Web",
    description: site.description,
    publisher: { "@id": `${site.url}/#organization` },
    ...(offers ? { offers } : {}),
  };
}

export function breadcrumbLd(trail: { name: string; path: string }[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export type Faq = { q: string; a: string };

export function faqLd(faqs: Faq[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function articleLd(article: {
  title: string;
  description: string;
  path: string;
  published: string;
  updated: string;
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    mainEntityOfPage: absoluteUrl(article.path),
    datePublished: article.published,
    dateModified: article.updated,
    author: { "@type": "Organization", name: site.name, url: site.url },
    publisher: { "@id": `${site.url}/#organization` },
    image: absoluteUrl("/opengraph-image"),
  };
}
