import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { planIncludes } from "@/lib/billing/plans";
import { getOrgPlan } from "@/lib/dashboard/queries";
import { StepCard, StepSkeleton } from "../card";
import { TeamForm } from "./team-form";

export default function OnboardingTeamPage() {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <TeamStep />
    </Suspense>
  );
}

async function TeamStep() {
  await requireUser("/onboarding/team");
  const org = (await getMemberships()).find((m) => m.role === "owner");
  if (!org) redirect("/onboarding/workspace");

  return (
    <StepCard
      eyebrow="Step 3 of 3"
      title={`Invite your team to ${org.orgName}`}
      lead="Hiring is a team sport. Invite the recruiters, hiring managers and interviewers you work with. Each person only sees what their role needs."
    >
      <TeamForm allowInterviewer={planIncludes(await getOrgPlan(org.orgId), "interviewer_role")} />
    </StepCard>
  );
}
