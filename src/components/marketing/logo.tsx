import Image from "next/image";
import { cx } from "./ui";

/** The folded-page "w" on its own. Decorative: put a text label beside it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image src="/logos/wexley-mark-color-256.png" alt="" width={28} height={28} className={cx("size-7", className)} />
  );
}

/** Mark and wordmark together. `inverse` is for dark backgrounds. */
export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <Image
      src={`/logos/wexley-logo-horizontal-${inverse ? "white" : "color"}-120h.png`}
      alt="Wexley"
      width={121}
      height={28}
      loading="eager"
      className="h-7 w-auto"
    />
  );
}
