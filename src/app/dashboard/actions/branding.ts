"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { actionContext } from "@/lib/dashboard/context";
import {
  BRANDING_BUCKET,
  BRANDING_IMAGE_LIMITS,
  BRANDING_IMAGE_TYPES,
  readBranding,
  readImagePath,
  type BrandingImageKind,
} from "@/lib/dashboard/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

/**
 * Workspace logo and cover photo. The browser uploads straight to storage with
 * a one-time signed URL, then asks the server to use the file: the server
 * checks it really is an image of the right size before recording it, and
 * deletes the one it replaces. Admins only, like the rest of the workspace
 * settings.
 */

export type BrandingUploadResult = { error?: string; path?: string; token?: string };
export type BrandingSaveResult = { error?: string; url?: string | null };

const kindSchema = z.enum(["logo", "cover"]);
const startSchema = z.object({
  kind: kindSchema,
  mimeType: z.enum(Object.keys(BRANDING_IMAGE_TYPES) as [keyof typeof BRANDING_IMAGE_TYPES, ...(keyof typeof BRANDING_IMAGE_TYPES)[]]),
  size: z.number().int().positive(),
});

const tooBig = (kind: BrandingImageKind) =>
  `That file is too large. Use an image up to ${BRANDING_IMAGE_LIMITS[kind].maxBytes / 1024 / 1024} MB.`;

export async function startBrandingUpload(input: unknown): Promise<BrandingUploadResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { error: "Use a PNG, JPG or WebP image." };
  const { kind, mimeType, size } = parsed.data;
  if (size > BRANDING_IMAGE_LIMITS[kind].maxBytes) return { error: tooBig(kind) };

  const path = `${ctx.org.orgId}/${kind}-${crypto.randomUUID()}.${BRANDING_IMAGE_TYPES[mimeType]}`;
  const { data, error } = await createAdminClient().storage.from(BRANDING_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("branding upload url failed", error);
    return { error: "We couldn't start the upload. Please try again." };
  }
  return { path, token: data.token };
}

/** The first bytes of each allowed format. The bucket only checks the declared type. */
function looksLike(bytes: Uint8Array, ext: string): boolean {
  const at = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  if (ext === "png") return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (ext === "jpg") return at(0, [0xff, 0xd8, 0xff]);
  if (ext === "webp") return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]);
  return false;
}

/** Use an uploaded image as the workspace's logo or cover photo. */
export async function saveBrandingImage(input: unknown): Promise<BrandingSaveResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = z.object({ kind: kindSchema, path: z.string().max(200) }).safeParse(input);
  const kind = parsed.success ? parsed.data.kind : null;
  const path = kind ? readImagePath(parsed.data!.path, kind, ctx.org.orgId) : null;
  if (!kind || !path) return { error: "That upload doesn't belong to this workspace." };

  const admin = createAdminClient();
  const bucket = admin.storage.from(BRANDING_BUCKET);
  const { data: file, error: downloadError } = await bucket.download(path);
  if (downloadError || !file) return { error: "We couldn't find that upload. Please try again." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const reject = async (error: string) => {
    await bucket.remove([path]);
    return { error };
  };
  if (bytes.byteLength > BRANDING_IMAGE_LIMITS[kind].maxBytes) return reject(tooBig(kind));
  if (!looksLike(bytes, path.split(".").pop()!)) return reject("That file isn't a PNG, JPG or WebP image.");

  const supabase = await createClient();
  const { data: current } = await supabase.from("organizations").select("branding").eq("id", ctx.org.orgId).maybeSingle();
  if (!current) return reject("We couldn't save that image. Please try again.");
  const raw = (current.branding ?? {}) as Record<string, Json>;
  const previous = readBranding(raw, ctx.org.orgId)[kind === "logo" ? "logoPath" : "coverPath"];

  // RLS: only admins may update the organization.
  const { data, error } = await supabase
    .from("organizations")
    .update({ branding: { ...raw, [`${kind}_path`]: path } })
    .eq("id", ctx.org.orgId)
    .select("branding");
  if (error || !data?.length) {
    if (error) console.error("save branding image failed", error);
    return reject("We couldn't save that image. Please try again.");
  }
  if (previous && previous !== path) await bucket.remove([previous]);
  refresh();
  return { url: readBranding(data[0].branding, ctx.org.orgId)[kind === "logo" ? "logoUrl" : "coverUrl"] };
}

export async function removeBrandingImage(kindInput: unknown): Promise<BrandingSaveResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  const parsed = kindSchema.safeParse(kindInput);
  if (!parsed.success) return { error: "Nothing to remove." };
  const kind = parsed.data;

  const supabase = await createClient();
  const { data: current } = await supabase.from("organizations").select("branding").eq("id", ctx.org.orgId).maybeSingle();
  if (!current) return { error: "We couldn't remove that image. Please try again." };
  const raw = (current.branding ?? {}) as Record<string, Json>;
  const previous = readBranding(raw, ctx.org.orgId)[kind === "logo" ? "logoPath" : "coverPath"];

  const { data, error } = await supabase
    .from("organizations")
    .update({ branding: { ...raw, [`${kind}_path`]: null } })
    .eq("id", ctx.org.orgId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("remove branding image failed", error);
    return { error: "We couldn't remove that image. Please try again." };
  }
  if (previous) await createAdminClient().storage.from(BRANDING_BUCKET).remove([previous]);
  refresh();
  return { url: null };
}
