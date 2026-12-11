"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/marketing/ui";

export function SettingsTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="mb-8 flex gap-1 overflow-x-auto border-b border-stone-200">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "text-stone-950" : "text-stone-500 hover:text-stone-800",
            )}
          >
            {t.label}
            <span
              aria-hidden="true"
              className={cx(
                "absolute inset-x-2 -bottom-px h-0.5 origin-center rounded-full bg-brand-600 transition-transform duration-300",
                active ? "scale-x-100" : "scale-x-0",
              )}
            />
          </Link>
        );
      })}
    </nav>
  );
}
