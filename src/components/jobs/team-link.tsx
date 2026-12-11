import type { ReactNode } from "react";
import { switchWorkspace } from "@/app/dashboard/actions/workspace";

/**
 * A button that opens a dashboard page in this company's workspace. It goes
 * through switchWorkspace, so someone on several teams lands in the right one.
 */
export function OpenInDashboard({
  orgId,
  next = "/dashboard",
  className,
  children,
}: {
  orgId: string;
  next?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form action={switchWorkspace.bind(null, orgId, next)} className="contents">
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
