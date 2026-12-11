import Link from "next/link";
import { pageMetadata } from "@/lib/marketing/seo";
import { LoginForm } from "./login-form";

export const metadata = pageMetadata({
  title: "Sign in",
  description: "Sign in to your Wexley hiring workspace.",
  path: "/login",
});

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Welcome back</h1>
      <p className="mt-2 text-stone-600">
        New to Wexley?{" "}
        <Link href="/signup" className="font-medium text-brand-700 hover:text-brand-800">
          Create a free account
        </Link>
      </p>
      <div className="mt-8">
        <LoginForm />
      </div>
    </>
  );
}
