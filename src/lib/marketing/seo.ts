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

export function softwareLd(offers?: { name: string; price: string; description: string }[]): JsonLdObject {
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
    ...(offers
      ? {
          offers: offers.map((o) => ({
            "@type": "Offer",
            name: o.name,
            description: o.description,
            ...(o.price ? { price: o.price, priceCurrency: "USD" } : {}),
          })),
        }
      : {}),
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
