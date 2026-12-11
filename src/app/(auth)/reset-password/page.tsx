import { pageMetadata } from "@/lib/marketing/seo";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata = pageMetadata({
  title: "Choose a new password",
  description: "Set a new password for your Wexley account.",
  path: "/reset-password",
  noindex: true,
});

/**
 * Reached from the recovery email via /auth/confirm, which signs the user in
 * with a short-lived recovery session. The action re-checks that session.
 */
export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Choose a new password</h1>
      <p className="mt-2 text-stone-600">After you save it, you&apos;ll go straight to your workspace.</p>
      <div className="mt-8">
        <ResetPasswordForm />
      </div>
    </>
  );
}
