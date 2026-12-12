import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";

export const metadata: Metadata = { title: "Account deleted" };

export default function AccountDeletedPage() {
  return (
    <>
      <h1 className="text-[1.75rem] leading-tight font-semibold text-stone-950">Your account is deleted</h1>
      <p className="mt-3 leading-7 text-stone-700">You&apos;ve been signed out. You can sign up again with the same email whenever you like.</p>
      <Link href="/" className={cx(buttonClass.secondary, "mt-6")}>
        Go to the home page
      </Link>
    </>
  );
}
