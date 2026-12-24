"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { captureSource } from "@/lib/apply/source";

/** Notes which shared link brought the visitor to these careers pages. Renders nothing. */
export function SourceTracker() {
  const { org } = useParams<{ org: string }>();
  useEffect(() => captureSource(org), [org]);
  return null;
}
