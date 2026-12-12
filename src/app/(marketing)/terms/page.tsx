import { notFound } from "next/navigation";
import { LegalPage } from "@/components/marketing/legal-page";
import { terms } from "@/lib/marketing/content/terms";
import { legal, legalPagesVisible } from "@/lib/marketing/legal";
import { pageMetadata } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: terms.title,
  description: terms.description,
  path: terms.path,
  noindex: !legal.published,
});

export default function TermsPage() {
  if (!legalPagesVisible()) notFound();
  return <LegalPage doc={terms} />;
}
