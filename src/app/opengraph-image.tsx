import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Wexley: hiring that starts with a resume, not a form";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  // Read synchronously, so the image is still built once rather than on every request.
  const png = readFileSync(join(process.cwd(), "public/logos/wexley-logo-horizontal-white-400h.png"));
  const logo = `data:image/png;base64,${png.toString("base64")}`;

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
          background: "linear-gradient(135deg, #121a54 0%, #1d2b8c 45%, #2f4bff 100%)",
          color: "white",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page */}
        <img src={logo} width={260} height={60} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 950 }}>
            Hiring that starts with a resume, not a form.
          </div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#c7d0fe", maxWidth: 900 }}>
            The applicant tracking system where candidates apply in seconds.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
