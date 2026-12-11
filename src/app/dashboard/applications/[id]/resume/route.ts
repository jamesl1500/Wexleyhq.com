import { NextResponse } from "next/server";
import { z } from "zod";
import { getDashboardContext } from "@/lib/dashboard/context";
import { isStaff } from "@/lib/dashboard/permissions";
import { getResumeFile } from "@/lib/dashboard/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * Open a candidate's resume. Signs a URL only on request (not on every page
 * render) and only for 60 seconds. Both the row lookup and the storage read run
 * as the signed-in user, so RLS and the storage policy (staff only) apply.
 */
export async function GET(_request: Request, { params }: RouteContext<"/dashboard/applications/[id]/resume">) {
  const { id } = await params;
  const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!z.uuid().safeParse(id).success) return notFound();

  const ctx = await getDashboardContext(`/dashboard/applications/${id}`);
  if (!isStaff(ctx.org.role)) return notFound();

  const file = await getResumeFile(ctx.org.orgId, id);
  if (!file) return notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("resumes").createSignedUrl(file.storage_path, 60, {
    download: file.file_name,
  });
  if (error || !data?.signedUrl) return notFound();

  return NextResponse.redirect(data.signedUrl, { status: 303, headers: { "Cache-Control": "no-store" } });
}
