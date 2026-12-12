import { Suspense } from "react";
import { Avatar, Card, PageHeader, Skeleton } from "@/components/dashboard/ui";
import { appOrigin } from "@/lib/auth/create-invites";
import { INVITE_ROLES } from "@/lib/auth/onboarding";
import { planIncludes } from "@/lib/billing/plans";
import { requireRole } from "@/lib/dashboard/context";
import { formatDate } from "@/lib/dashboard/format";
import { ROLE_LABELS, canEditMember, isAdmin, type AssignableRole } from "@/lib/dashboard/permissions";
import { getOrgPlan, getTeam } from "@/lib/dashboard/queries";
import { InviteForm, InviteRowControls, MemberControls } from "./team-client";

export const metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <>
      <PageHeader title="Team" description="Who can see and act on candidates in this workspace." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Team />
      </Suspense>
    </>
  );
}

async function Team() {
  const { user, org } = await requireRole("staff", "/dashboard/team");
  const admin = isAdmin(org.role);
  const [{ members, invites }, plan] = await Promise.all([getTeam(org.orgId, admin), getOrgPlan(org.orgId)]);
  const allowInterviewer = planIncludes(plan, "interviewer_role");
  const origin = await appOrigin();
  const now = new Date();
  const roleDescriptions = Object.fromEntries(INVITE_ROLES.map((r) => [r.value, r.description]));

  return (
    <div className="space-y-8">
      {admin && (
        <section>
          <h2 className="mb-3 text-base font-semibold text-stone-950">Invite someone</h2>
          <Card className="p-4 sm:p-5">
            <InviteForm allowInterviewer={allowInterviewer} />
          </Card>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-base font-semibold text-stone-950">Members ({members.length})</h2>
        <Card className="divide-y divide-stone-100">
          {members.map((m) => {
            const name = m.full_name || m.email;
            const editable = canEditMember({ id: user.id, role: org.role }, { id: m.user_id, role: m.role });
            return (
              <div key={m.user_id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={name} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-stone-900">
                      {name}
                      {m.user_id === user.id && <span className="font-normal text-stone-500"> (you)</span>}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {m.email} · joined {formatDate(m.joined_at, now)}
                    </p>
                  </div>
                </div>
                {editable ? (
                  <MemberControls userId={m.user_id} name={name} role={m.role as AssignableRole} allowInterviewer={allowInterviewer} />
                ) : (
                  <span className="text-sm text-stone-600" title={roleDescriptions[m.role]}>
                    {ROLE_LABELS[m.role]}
                  </span>
                )}
              </div>
            );
          })}
        </Card>
      </section>

      {admin && invites.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-semibold text-stone-950">Pending invitations ({invites.length})</h2>
          <Card className="divide-y divide-stone-100">
            {invites.map((i) => {
              const expired = new Date(i.expires_at) < now;
              return (
                <div key={i.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-stone-900">{i.email}</p>
                    <p className="text-xs text-stone-500">
                      {ROLE_LABELS[i.role]} ·{" "}
                      {expired ? <span className="text-amber-700">expired</span> : `expires ${formatDate(i.expires_at, now)}`}
                    </p>
                  </div>
                  <InviteRowControls inviteId={i.id} url={`${origin}/invite/${i.token}`} />
                </div>
              );
            })}
          </Card>
        </section>
      )}
    </div>
  );
}
