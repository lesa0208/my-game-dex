import Link from "next/link";
import type { ReactNode } from "react";

import { LogoMark, LogoWordmark } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";

/**
 * `account` is the account area (the account menu, or sign in), rendered separately because it
 * reads the session. The logo never shrinks; the account area fits beside it from 320px up.
 *
 * UX-7 (product owner): no global search here (Explore, the collection, each shelf, the wishlist
 * and the add flows have their own), and no messages or notifications (not part of the product
 * yet): the header holds the logo on phones and the account area.
 */
export function AppHeader({ account }: { account: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur sm:gap-3 sm:px-4 md:h-16 md:px-6">
      <Link
        href="/home"
        aria-label={`${siteConfig.name} home`}
        className="flex h-10 shrink-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring md:hidden"
      >
        <LogoMark className="size-6" />
        <LogoWordmark className="text-xs max-[379px]:hidden" />
      </Link>

      <div className="ml-auto flex min-w-0 items-center gap-0.5">{account}</div>
    </header>
  );
}
