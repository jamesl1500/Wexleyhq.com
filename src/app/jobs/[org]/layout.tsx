import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { SourceTracker } from "@/components/jobs/source-tracker";
import { OpenInDashboard } from "@/components/jobs/team-link";
import { LogoMark } from "@/components/marketing/logo";
import { accentHex } from "@/lib/dashboard/settings";
import { getPublicOrg } from "@/lib/jobs/public";
import { getTeamMembership } from "@/lib/jobs/team";

/** The company's branded shell around its careers pages. */
export default function CareersLayout({ children, params }: LayoutProps<"/jobs/[org]">) {
  return (
    <div className="flex flex-1 flex-col bg-stone-50">
      <Suspense fallback={<HeaderSkeleton />}>
        <CareersHeader params={params} />
      </Suspense>
      <Suspense fallback={null}>
        <SourceTracker />
      </Suspense>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-stone-500">
          <p>Your application is shared only with the hiring team you apply to.</p>
          <Link href="/" className="inline-flex items-center gap-1.5 transition hover:text-stone-800">
            <LogoMark className="size-4" />
            Hiring with Wexley
          </Link>
        </div>
      </footer>
    </div>
  );
}

async function CareersHeader({ params }: { params: LayoutProps<"/jobs/[org]">["params"] }) {
  const { org: slug } = await params;
  const [org, team] = await Promise.all([getPublicOrg(slug), getTeamMembership(slug)]);
  if (!org) return <HeaderSkeleton static />;
  const accent = accentHex(org.branding.accent);
  const website = org.branding.website;

  return (
    <header className="border-b border-stone-200 bg-white">
      {team && (
        <div className="bg-stone-900 text-stone-200">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-6 py-2 text-xs">
            <p>
              You&apos;re on the {org.name} hiring team. This is the careers page candidates see.
            </p>
            <OpenInDashboard
              orgId={team.orgId}
              className="font-semibold text-white underline-offset-2 hover:underline"
            >
              Go to dashboard →
            </OpenInDashboard>
          </div>
        </div>
      )}
      <div aria-hidden="true" className="h-1" style={{ backgroundColor: accent }} />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href={`/jobs/${org.slug}`} className="flex min-w-0 items-center gap-3">
          {org.branding.logoUrl ? (
            <Image
              src={org.branding.logoUrl}
              alt=""
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-lg bg-white object-contain ring-1 ring-stone-200"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              {org.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span className="truncate font-semibold tracking-tight text-stone-950">{org.name}</span>
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          <Link href={`/jobs/${org.slug}`} className="font-medium text-stone-600 transition hover:text-stone-950">
            Open roles
          </Link>
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden font-medium text-stone-600 transition hover:text-stone-950 sm:inline"
            >
              {website.replace(/^https?:\/\//, "").replace(/\/$/, "")} ↗
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}

function HeaderSkeleton({ static: isStatic = false }: { static?: boolean }) {
  return (
    <header className="border-b border-stone-200 bg-white" aria-busy={isStatic ? undefined : true}>
      <div className="h-1 bg-stone-200" />
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-6">
        <div className={isStatic ? "size-9 rounded-lg bg-stone-200" : "size-9 animate-pulse rounded-lg bg-stone-200"} />
        <div className={isStatic ? "h-4 w-32 rounded bg-stone-200" : "h-4 w-32 animate-pulse rounded bg-stone-200"} />
      </div>
    </header>
  );
}
