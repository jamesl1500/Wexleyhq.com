"use server";

import { actionContext } from "@/lib/dashboard/context";
import { searchDashboard } from "@/lib/dashboard/queries";

export type SearchResults = Awaited<ReturnType<typeof searchDashboard>>;

/** Command palette search: candidates and jobs in the active workspace (staff only). */
export async function search(query: unknown): Promise<SearchResults> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return { candidates: [], jobs: [] };
  try {
    return await searchDashboard(ctx.org.orgId, query);
  } catch (error) {
    console.error("dashboard search failed", error);
    return { candidates: [], jobs: [] };
  }
}
