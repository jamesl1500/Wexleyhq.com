import { describe, expect, it } from "vitest";
import { canEditMember, canManageJobs, canMoveCandidates, isAdmin, isStaff, type Role } from "./permissions";

const ROLES: Role[] = ["owner", "admin", "recruiter", "hiring_manager", "interviewer"];

// Must stay in step with private.is_org_staff / can_manage_jobs / is_org_admin in the migrations.
const matrix: Record<Role, { staff: boolean; jobs: boolean; move: boolean; admin: boolean }> = {
  owner: { staff: true, jobs: true, move: true, admin: true },
  admin: { staff: true, jobs: true, move: true, admin: true },
  recruiter: { staff: true, jobs: true, move: true, admin: false },
  hiring_manager: { staff: true, jobs: false, move: true, admin: false },
  interviewer: { staff: false, jobs: false, move: false, admin: false },
};

describe("role capabilities", () => {
  it.each(ROLES)("%s matches the database rules", (role) => {
    expect({
      staff: isStaff(role),
      jobs: canManageJobs(role),
      move: canMoveCandidates(role),
      admin: isAdmin(role),
    }).toEqual(matrix[role]);
  });
});

describe("canEditMember", () => {
  const me = (role: Role) => ({ id: "me", role });
  const them = (role: Role) => ({ id: "them", role });

  it("lets admins and owners edit non-owners", () => {
    for (const actor of ["owner", "admin"] as const) {
      for (const target of ["admin", "recruiter", "hiring_manager", "interviewer"] as const) {
        expect(canEditMember(me(actor), them(target))).toBe(true);
      }
    }
  });

  it("never allows editing the owner", () => {
    expect(canEditMember(me("admin"), them("owner"))).toBe(false);
    expect(canEditMember(me("owner"), them("owner"))).toBe(false);
  });

  it("never allows editing yourself", () => {
    expect(canEditMember(me("admin"), { id: "me", role: "admin" })).toBe(false);
  });

  it.each(["recruiter", "hiring_manager", "interviewer"] as const)("%s can't edit anyone", (role) => {
    expect(canEditMember(me(role), them("interviewer"))).toBe(false);
  });
});
