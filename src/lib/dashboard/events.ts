/** Turn audit-trail events into readable lines for the activity timeline. */

type Payload = Record<string, unknown> | null | undefined;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function describeEvent(type: string, payload: Payload): string {
  const p = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
  switch (type) {
    case "application.submitted": {
      const source = str(p.source);
      return source ? `Applied via ${source}` : "Applied";
    }
    case "stage_changed": {
      const to = str(p.to) ?? "another stage";
      if (p.to_kind === "rejected") {
        const reason = str(p.reason);
        return reason ? `Rejected: ${reason}` : "Rejected";
      }
      if (p.to_kind === "hired") return "Marked as hired";
      const from = str(p.from);
      return from ? `Moved from ${from} to ${to}` : `Moved to ${to}`;
    }
    default:
      return type.replace(/[._]/g, " ");
  }
}
