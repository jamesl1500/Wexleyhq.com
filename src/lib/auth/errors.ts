type MaybeAuthError = { code?: string; message?: string; status?: number } | null | undefined;

/** Turn Supabase Auth errors into messages a person can act on. */
export function authErrorMessage(error: MaybeAuthError, fallback = "Something went wrong. Please try again."): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "That email and password don't match. Check them and try again, or reset your password.";
    case "email_not_confirmed":
      return "Please confirm your email first. We can send you a new confirmation link.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Try signing in instead.";
    case "weak_password":
      return error.message?.includes("pwned") || error.message?.toLowerCase().includes("leaked")
        ? "This password has appeared in a data breach. Please choose a different one."
        : "Please choose a stronger password: at least 8 characters, ideally a short phrase.";
    case "same_password":
      return "Your new password must be different from your current one.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a minute and try again.";
    case "otp_expired":
      return "That link has expired. Request a new one below.";
    case "signup_disabled":
      return "New sign-ups are paused right now. Book a demo and we'll get you set up.";
    case "session_not_found":
    case "refresh_token_not_found":
      return "Your session has expired. Please sign in again.";
    default:
      return fallback;
  }
}
