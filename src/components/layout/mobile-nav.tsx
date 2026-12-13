"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { activeHref, type NavigationItem, navigationFor } from "@/config/navigation";
import { cn } from "@/lib/utils";

function MobileNavLinks({ pathname, mobileItems }: { pathname: string | null; mobileItems: readonly NavigationItem[] }) {
  const active = pathname === null ? null : activeHref(pathname, mobileItems);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}>
        {mobileItems.map(({ href, icon: Icon, label, shortLabel }) => {
          const isActive = active === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors motion-reduce:transition-none outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-5", isActive && "text-primary")}
                />
                <span>{shortLabel ?? label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ActiveMobileNav({ mobileItems }: { mobileItems: readonly NavigationItem[] }) {
  return <MobileNavLinks pathname={usePathname()} mobileItems={mobileItems} />;
}

/**
 * Below a route with a runtime param, such as /games/[slug], the pathname is only
 * known at request time, so the links render without an active item first.
 */
export function MobileNav({ signedIn = false }: { signedIn?: boolean }) {
  const mobileItems = navigationFor(signedIn).filter((item) => item.inMobileNav);
  return (
    <Suspense fallback={<MobileNavLinks pathname={null} mobileItems={mobileItems} />}>
      <ActiveMobileNav mobileItems={mobileItems} />
    </Suspense>
  );
}
