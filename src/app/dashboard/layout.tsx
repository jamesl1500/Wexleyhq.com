import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, type NavItem } from "@/components/dashboard/nav";
import { Avatar, Skeleton } from "@/components/dashboard/ui";
import { Logo } from "@/components/marketing/logo";
import { getDashboardContext } from "@/lib/dashboard/context";
import { ROLE_LABELS, isAdmin, isStaff } from "@/lib/dashboard/permissions";
import { signOut } from "../(auth)/actions";
import { switchWorkspace } from "./actions/workspace";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Wexley" },
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex min-h-dvh flex-1 bg-stone-50">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link href="/dashboard" aria-label="Dashboard home">
            <Logo />
          </Link>
        </div>
        <Suspense fallback={<SidebarSkeleton />}>
          <Sidebar />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-stone-200 bg-white lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Link href="/dashboard" aria-label="Dashboard home">
              <Logo />
            </Link>
            <form action={signOut}>
              <button type="submit" className="text-sm font-medium text-stone-600 hover:text-stone-950">
                Sign out
              </button>
            </form>
          </div>
          <div className="px-3 pb-2">
            <Suspense fallback={<Skeleton className="h-9 w-full" />}>
              <MobileNav />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

async function navItems(): Promise<NavItem[]> {
  const { org } = await getDashboardContext();
  return [
    { href: "/dashboard", label: "Overview", icon: "home" },
    ...(isStaff(org.role)
      ? ([
          { href: "/dashboard/jobs", label: "Jobs", icon: "jobs" },
          { href: "/dashboard/candidates", label: "Candidates", icon: "people" },
          { href: "/dashboard/team", label: "Team", icon: "team" },
        ] satisfies NavItem[])
      : []),
    ...(isAdmin(org.role) ? ([{ href: "/dashboard/settings", label: "Settings", icon: "settings" }] satisfies NavItem[]) : []),
  ];
}

async function Sidebar() {
  const [{ user, org, memberships }, items] = await Promise.all([getDashboardContext(), navItems()]);
  return (
    <>
      <div className="px-3 pb-3">
        {memberships.length > 1 ? (
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-2.5 py-2 text-sm font-semibold text-stone-900 ring-1 ring-stone-200 hover:bg-stone-50">
              <span className="truncate">{org.orgName}</span>
              <span aria-hidden="true" className="text-stone-400">
                ⌄
              </span>
            </summary>
            <ul className="absolute inset-x-0 z-10 mt-1 rounded-lg bg-white p-1 shadow-lg ring-1 ring-stone-200">
              {memberships.map((m) => (
                <li key={m.orgId}>
                  <form action={switchWorkspace.bind(null, m.orgId)}>
                    <button
                      type="submit"
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-stone-50"
                    >
                      <span className="truncate">{m.orgName}</span>
                      {m.orgId === org.orgId && <span className="text-brand-600">✓</span>}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p className="truncate px-2.5 py-2 text-sm font-semibold text-stone-900">{org.orgName}</p>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-3">
        <NavLinks items={items} />
      </div>
      <div className="border-t border-stone-200 p-3">
        <div className="flex items-center gap-2.5 px-1">
          <Avatar name={user.fullName ?? user.email} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-stone-900">{user.fullName ?? user.email}</p>
            <p className="truncate text-xs text-stone-500">{ROLE_LABELS[org.role]}</p>
          </div>
        </div>
        <form action={signOut} className="mt-2">
          <button type="submit" className="w-full rounded-md px-2.5 py-1.5 text-left text-sm text-stone-600 hover:bg-stone-50">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}

async function MobileNav() {
  return <NavLinks items={await navItems()} orientation="horizontal" />;
}

function SidebarSkeleton() {
  return (
    <div className="space-y-3 px-5">
      <Skeleton className="h-8 w-full" />
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-7 w-3/4" />
      ))}
    </div>
  );
}
