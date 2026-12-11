import { EMAIL_SAMPLES } from "@/lib/email/samples";

/** Development only: one template rendered with sample data. ?format=text for the plain-text part. */
export async function GET(request: Request, { params }: RouteContext<"/dev/emails/[name]">) {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });
  const { name } = await params;
  const sample = EMAIL_SAMPLES[name];
  if (!sample) return new Response("Unknown template", { status: 404 });

  const email = sample.render();
  const asText = new URL(request.url).searchParams.get("format") === "text";
  return new Response(asText ? `Subject: ${email.subject}\n\n${email.text}` : email.html, {
    headers: { "Content-Type": `${asText ? "text/plain" : "text/html"}; charset=utf-8` },
  });
}
