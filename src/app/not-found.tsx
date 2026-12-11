import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-24 text-center">
      <p className="font-mono text-sm text-brand-600">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-stone-950">We couldn&apos;t find that page</h1>
      <p className="mt-4 text-stone-600">
        The link may be out of date, or the job may have been filled. Try one of these instead.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm font-medium">
        <Link href="/" className="rounded-lg bg-brand-600 px-4 py-2.5 text-white hover:bg-brand-700">
          Wexley home
        </Link>
        <Link href="/product" className="rounded-lg px-4 py-2.5 text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">
          Product
        </Link>
        <Link href="/guides" className="rounded-lg px-4 py-2.5 text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">
          Guides
        </Link>
      </div>
    </main>
  );
}
