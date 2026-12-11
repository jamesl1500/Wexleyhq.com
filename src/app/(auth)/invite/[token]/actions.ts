"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function acceptInvite(token: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("different email")) return { error: "This invitation was sent to a different email address." };
    if (message.includes("expired")) return { error: "This invitation has expired. Ask your teammate to send a new one." };
    if (message.includes("already used")) return { error: "This invitation has already been used." };
    if (message.includes("not found")) return { error: "This invitation link isn't valid. Ask your teammate to send a new one." };
    if (error.code === "42501") redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
    console.error("accept_invitation failed", error);
    return { error: "We couldn't accept this invitation. Please try again." };
  }
  redirect("/dashboard?joined=1");
}

export async function signOutAndSwitch(token: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
}
