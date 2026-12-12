import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/marketing/logo";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-16 max-w-xl items-center px-6">
          <Link href="/" aria-label="Wexley home">
            <Logo />
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12">{children}</main>
    </div>
  );
}
