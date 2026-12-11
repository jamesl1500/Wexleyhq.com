import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getMemberships, requireUser } from "@/lib/auth/session";
import { StepCard, StepSkeleton } from "./card";
import { ProfileForm } from "./profile-form";

export default function OnboardingProfilePage() {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <ProfileStep />
    </Suspense>
  );
}

async function ProfileStep() {
  const user = await requireUser("/onboarding");
  // Already part of a workspace (finished onboarding or joined by invite).
  if ((await getMemberships()).length > 0) redirect("/dashboard");

  const firstName = user.fullName?.split(" ")[0];
  return (
    <StepCard
      eyebrow="Step 1 of 3"
      title={firstName ? `Welcome to Wexley, ${firstName}` : "Welcome to Wexley"}
      lead="A couple of quick questions so we can set things up for how you hire. This takes about two minutes."
    >
      <ProfileForm defaultName={user.fullName ?? ""} defaultRole={user.hiringRole ?? ""} />
    </StepCard>
  );
}
