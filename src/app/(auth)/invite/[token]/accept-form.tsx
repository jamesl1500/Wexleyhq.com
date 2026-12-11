"use client";

import { useActionState } from "react";
import { Alert, SubmitButton } from "@/components/auth/form";
import { acceptInvite } from "./actions";

export function AcceptInviteForm({ token, orgName }: { token: string; orgName: string }) {
  const [state, action] = useActionState(acceptInvite.bind(null, token), {});
  return (
    <form action={action} className="mt-8 space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      <SubmitButton pendingLabel="Joining…">Join {orgName}</SubmitButton>
    </form>
  );
}
