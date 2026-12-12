import { notFound } from "next/navigation";
import { LegalPage } from "@/components/marketing/legal-page";
import { privacy } from "@/lib/marketing/content/privacy";
import { legal, legalPagesVisible } from "@/lib/marketing/legal";
import { pageMetadata } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: privacy.title,
  description: privacy.description,
  path: privacy.path,
  noindex: !legal.published,
});

export default function PrivacyPage() {
  if (!legalPagesVisible()) notFound();
  return <LegalPage doc={privacy} />;
}
