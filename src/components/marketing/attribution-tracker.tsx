"use client";

import { useEffect } from "react";
import { captureAttribution } from "@/lib/marketing/attribution";

/** Records the visitor's first landing page, referrer and UTM tags. Renders nothing. */
export function AttributionTracker() {
  useEffect(() => {
    captureAttribution();
  }, []);
  return null;
}
