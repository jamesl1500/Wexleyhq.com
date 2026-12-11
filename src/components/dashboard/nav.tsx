"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/marketing/ui";

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };

const ICONS = {
  home: "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z",
  jobs: "M7 6V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V6m-9.5 0h13a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z",
  people: "M7.5 9a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5a5 5 0 0 1 10 0M13 4a2.5 2.5 0 0 1 0 5M15 12a4.5 4.5 0 0 1 2.5 4.5",
  team: "M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17a6 6 0 0 1 12 0",
  calendar: "M4 6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5zM4 9h12M7.5 3v3.5M12.5 3v3.5",
  settings:
    "M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16.2 11.6l1.3 1-1.5 2.6-1.6-.5a6 6 0 0 1-1.5.9l-.3 1.6h-3l-.3-1.6a6 6 0 0 1-1.5-.9l-1.6.5-1.5-2.6 1.3-1a6 6 0 0 1 0-1.8l-1.3-1 1.5-2.6 1.6.5a6 6 0 0 1 1.5-.9L9.4 3h3l.3 1.6a6 6 0 0 1 1.5.9l1.6-.5 1.5 2.6-1.3 1a6 6 0 0 1 0 1.8z",
} as const;

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ items, orientation = "vertical" }: { items: NavItem[]; orientation?: "vertical" | "horizontal" }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard">
      <ul className={cx(orientation === "vertical" ? "space-y-0.5" : "flex gap-1 overflow-x-auto")}>
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap transition",
                  active ? "bg-stone-100 text-stone-950" : "text-stone-600 hover:bg-stone-50 hover:text-stone-900",
                )}
              >
                {orientation === "vertical" && (
                  <span
                    aria-hidden="true"
                    className={cx(
                      "absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-brand-600 transition-all duration-300",
                      active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0",
                    )}
                  />
                )}
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  className={cx("size-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110", active && "text-brand-600")}
                  aria-hidden="true"
                >
                  <path d={ICONS[item.icon]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
