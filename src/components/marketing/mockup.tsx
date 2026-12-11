import type { MockupKey } from "@/lib/marketing/content/features";
import { AutofillDemo } from "./autofill-demo";
import { ApplicationMock, CareersMock, PermissionsMock, PipelineMock, ScorecardMock } from "./mockups";

/** Render a product illustration by key, so content files can reference visuals. */
export function Mockup({ kind, className }: { kind: MockupKey; className?: string }) {
  switch (kind) {
    case "autofill":
      return <AutofillDemo className={className} />;
    case "careers":
      return <CareersMock className={className} />;
    case "pipeline":
      return <PipelineMock className={className} />;
    case "scorecard":
      return <ScorecardMock className={className} />;
    case "application":
      return <ApplicationMock className={className} />;
    case "permissions":
      return <PermissionsMock className={className} />;
  }
}

/** Soft brand backdrop behind a mockup. */
export function Stage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative isolate min-w-0 ${className ?? ""}`}>
      <div
        aria-hidden="true"
        className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-100 via-white to-amber-50 sm:-inset-8"
      />
      {children}
    </div>
  );
}
