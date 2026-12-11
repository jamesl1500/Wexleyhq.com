"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A role that was closed, unpublished or never existed: point back to the open ones. */
export default function JobNotFound() {
  const pathname = usePathname();
  const orgSlug = pathname?.split("/")[2];
  const rolesHref = orgSlug ? `/jobs/${orgSlug}` : "/";

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-6 py-24 text-center">
      <p className="text-sm font-medium text-stone-500">Role unavailable</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-950">This role is no longer open</h1>
      <p className="mt-3 text-stone-600">
        It may have been filled or taken down. Other roles might still be a good fit.
      </p>
      <Link
        href={rolesHref}
        className="mt-8 inline-flex h-11 items-center rounded-lg bg-stone-900 px-5 text-sm font-semibold text-white transition hover:bg-stone-700"
      >
        See open roles
      </Link>
    </div>
  );
}
