"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { activeHref, type NavigationItem, navigationFor } from "@/config/navigation";
import { cn } from "@/lib/utils";

function SidebarNavLinks({ pathname, items }: { pathname: string | null; items: readonly NavigationItem[] }) {
  const active = pathname === null ? null : activeHref(pathname, items);
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {items.map(({ href, icon: Icon, label }) => {
          const isActive = active === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                title={label}
                className={cn(
                  "flex h-11 items-center justify-center gap-3 rounded-lg text-sm font-medium transition-colors motion-reduce:transition-none outline-none focus-visible:ring-3 focus-visible:ring-ring lg:justify-start lg:px-3",
                  isActive
                    ? "bg-sidebar-accent text-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-5 shrink-0", isActive && "text-primary")}
                />
                <span className="hidden lg:inline">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ActiveSidebarNav({ items }: { items: readonly NavigationItem[] }) {
  return <SidebarNavLinks pathname={usePathname()} items={items} />;
}

/**
 * Below a route with a runtime param, such as /games/[slug], the pathname is only
 * known at request time, so the links render without an active item first.
 */
export function SidebarNav({ signedIn = false }: { signedIn?: boolean }) {
  const items = navigationFor(signedIn);
  return (
    <Suspense fallback={<SidebarNavLinks pathname={null} items={items} />}>
      <ActiveSidebarNav items={items} />
    </Suspense>
  );
}
