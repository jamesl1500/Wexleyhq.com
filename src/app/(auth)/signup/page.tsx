import Link from "next/link";
import { pageMetadata } from "@/lib/marketing/seo";
import { SignupForm } from "./signup-form";

export const metadata = pageMetadata({
  title: "Create Your Free Account",
  description:
    "Start hiring with Wexley for free. Publish your first job with a hosted careers page and Claude-powered resume autofill. No credit card required.",
  path: "/signup",
});

export default function SignupPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Create your free account</h1>
      <p className="mt-2 text-stone-600">
        Already using Wexley?{" "}
        <Link href="/login" className="font-medium text-brand-700 hover:text-brand-800">
          Sign in
        </Link>
      </p>
      <div className="mt-8">
        <SignupForm />
      </div>
    </>
  );
}
