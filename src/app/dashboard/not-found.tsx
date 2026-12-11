import Link from "next/link";
import { buttonClass } from "@/components/dashboard/ui";

export default function DashboardNotFound() {
  return (
    <div className="py-20 text-center">
      <p className="text-sm font-medium text-brand-700">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-950">We couldn&apos;t find that</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
        It may have been removed, or it belongs to a workspace you don&apos;t have access to.
      </p>
      <Link href="/dashboard" className={`${buttonClass.primary} mt-6`}>
        Back to the dashboard
      </Link>
    </div>
  );
}
