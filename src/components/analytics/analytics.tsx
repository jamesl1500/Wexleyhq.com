"use client";

import { useEffect } from "react";
import { startAnalytics, track } from "@/lib/analytics";

/** Starts Google Analytics and records clicks on the sign-up, demo and email links. Renders nothing. */
export function Analytics() {
  useEffect(() => {
    startAnalytics();

    function onClick(e: MouseEvent) {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      const href = link.getAttribute("href")!;
      if (href.startsWith("mailto:")) {
        track("contact_click", { page: window.location.pathname });
        return;
      }
      const destination = /^\/(signup|demo)(?=$|\?)/.exec(href)?.[1];
      if (destination) {
        track("cta_click", {
          destination,
          link_text: link.textContent?.trim().slice(0, 100),
          page: window.location.pathname,
        });
      }
    }

    // Capture, so the click is recorded before the router changes the page.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
