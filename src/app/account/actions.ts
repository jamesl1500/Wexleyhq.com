"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ACTIVE_ORG_COOKIE } from "@/lib/dashboard/context";
import { createClient } from "@/lib/supabase/server";

/** Delete your own sign-in and profile. For staff and candidates alike. */
export async function deleteAccount(typedEmail: string): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Sign in again to continue." };
  if (String(typedEmail).trim().toLowerCase() !== user.email.trim().toLowerCase()) {
    return { error: "That doesn't match your email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_account");
  if (error) {
    if (error.hint === "owns_workspace") return { error: "You still own a workspace. Delete it first, then your account." };
    if (error.code === "42501") return { error: "Your session has ended. Sign in again to continue." };
    console.error("delete account failed", error);
    return { error: "We couldn't delete your account. Please try again." };
  }

  // The session went with the account; this only clears this browser's cookies.
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(ACTIVE_ORG_COOKIE);
  redirect("/account/deleted");
}
