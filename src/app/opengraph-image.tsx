import { ImageResponse } from "next/og";

export const alt = "Wexley: hiring that starts with a resume, not a form";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #1f1159 0%, #351f85 45%, #5a34eb 100%)",
          color: "white",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "white",
              color: "#5a34eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 34,
              fontWeight: 700,
            }}
          >
            W
          </div>
          <div style={{ fontSize: 36, fontWeight: 600 }}>Wexley</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 950 }}>
            Hiring that starts with a resume, not a form.
          </div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#cdc9ff", maxWidth: 900 }}>
            The applicant tracking system where candidates apply in seconds.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
