import { pageMetadata } from "@/lib/marketing/seo";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = pageMetadata({
  title: "Reset your password",
  description: "Get a link to reset your Wexley password.",
  path: "/forgot-password",
  noindex: true,
});

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
