import { NextResponse } from "next/server";
import type { z } from "zod";

export function jsonError(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

/** Parse a JSON body with a Zod schema; returns the data or a 400 response. */
export async function readJson<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ data: z.output<T> } | { response: NextResponse }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { response: jsonError(400, "Request body must be JSON") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { response: jsonError(400, "Invalid request", parsed.error.flatten()) };
  }
  return { data: parsed.data };
}

/** Check the first bytes so a renamed file can't slip past the MIME type the client claims. */
export function looksLike(mimeType: string, bytes: ArrayBuffer): boolean {
  const head = new Uint8Array(bytes.slice(0, 5));
  if (mimeType === "application/pdf") {
    return String.fromCharCode(...head) === "%PDF-";
  }
  // .docx is a zip archive: "PK\x03\x04"
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}
