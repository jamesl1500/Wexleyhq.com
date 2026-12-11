import Link from "next/link";

export default function ApplicationNotFound() {
  return (
    <div className="animate-fade-up py-16 text-center">
      <h1 className="text-xl font-semibold text-stone-950">We couldn&apos;t find that application</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
        It may belong to a different email address, or the hiring team may have removed it. You only see applications
        sent with the email you signed in with.
      </p>
      <Link href="/candidate" className="mt-6 inline-flex h-10 items-center rounded-lg bg-stone-900 px-4 text-sm font-semibold text-white hover:bg-stone-700">
        Your applications
      </Link>
    </div>
  );
}
