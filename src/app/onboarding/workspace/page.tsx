import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { site } from "@/lib/marketing/site";
import { StepCard, StepSkeleton } from "../card";
import { WorkspaceForm } from "./workspace-form";

export default function OnboardingWorkspacePage() {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <WorkspaceStep />
    </Suspense>
  );
}

async function WorkspaceStep() {
  await requireUser("/onboarding/workspace");
  const memberships = await getMemberships();
  if (memberships.some((m) => m.role === "owner")) redirect("/onboarding/team");
  if (memberships.length > 0) redirect("/dashboard");

  return (
    <StepCard
      eyebrow="Step 2 of 3"
      title="Create your workspace"
      lead="Your workspace is where your team manages jobs and candidates. It also gives you a public careers page right away."
    >
      <WorkspaceForm host={new URL(site.url).host} />
    </StepCard>
  );
}
