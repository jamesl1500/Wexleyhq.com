import { notFound } from "next/navigation";
import { EMAIL_SAMPLES } from "@/lib/email/samples";

export const metadata = { title: "Email previews", robots: { index: false } };

/** Development only: every transactional email, rendered with sample data. */
export default function EmailPreviews() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Email previews</h1>
      <p className="mt-1 text-sm text-stone-600">Sample data only. Nothing here sends an email.</p>
      <ul className="mt-6 divide-y divide-stone-200 rounded-xl bg-white ring-1 ring-stone-200">
        {Object.entries(EMAIL_SAMPLES).map(([name, sample]) => (
          <li key={name} className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-stone-900">{sample.label}</span>
              <span className="block truncate text-xs text-stone-500">{sample.render().subject}</span>
            </span>
            <span className="flex shrink-0 gap-3 text-sm">
              <a href={`/dev/emails/${name}`} className="font-medium text-stone-900 hover:underline">
                HTML
              </a>
              <a href={`/dev/emails/${name}?format=text`} className="text-stone-600 hover:underline">
                Text
              </a>
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
