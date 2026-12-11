import { ThanksPage } from "@/components/marketing/thanks";
import { pageMetadata } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "Demo Requested",
  description: "Thanks for booking a Wexley demo. We'll be in touch within one business day.",
  path: "/demo/thanks",
  noindex: true,
});

export default function DemoThanksPage() {
  return (
    <ThanksPage
      title="Thanks, your demo request is in."
      lead="A member of our team will email you within one business day with a few times to meet."
      steps={[
        "We'll email you within one business day with times that work.",
        "Send us a job description you're hiring for, and we'll set it up before the call.",
        "In the demo, you'll apply to your own role as a candidate and see what your team sees.",
      ]}
      cta={{ href: "/product", label: "Explore the platform" }}
    />
  );
}
