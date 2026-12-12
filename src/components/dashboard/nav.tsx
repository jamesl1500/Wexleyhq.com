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
    "M8.48 4.71L8.59 2.74L11.41 2.74L11.52 4.71A5.5 5.5 0 0 1 13.82 6.04L15.58 5.15L17 7.59L15.34 8.67A5.5 5.5 0 0 1 15.34 11.33L17 12.41L15.58 14.85L13.82 13.96A5.5 5.5 0 0 1 11.52 15.29L11.41 17.26L8.59 17.26L8.48 15.29A5.5 5.5 0 0 1 6.18 13.96L4.42 14.85L3 12.41L4.66 11.33A5.5 5.5 0 0 1 4.66 8.67L3 7.59L4.42 5.15L6.18 6.04A5.5 5.5 0 0 1 8.48 4.71zM10 12.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z",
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
