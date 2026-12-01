import {
  Bell,
  Compass,
  Heart,
  House,
  Library,
  type LucideIcon,
  Mail,
  Settings,
  UserRound,
  Users,
} from "lucide-react";

export type NavigationItem = {
  label: string;
  /** Shorter label for the mobile bottom navigation. */
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  /** Shown in the five-slot bottom navigation on mobile. */
  inMobileNav: boolean;
  /** Other paths this item stands for (UX-5: My Collection's overview also covers /collection). */
  covers?: readonly string[];
};

export const navigationItems: readonly NavigationItem[] = [
  { label: "Home", href: "/home", icon: House, inMobileNav: true },
  { label: "Explore", href: "/explore", icon: Compass, inMobileNav: true },
  {
    label: "My Collection",
    shortLabel: "Collection",
    href: "/collection",
    icon: Library,
    inMobileNav: true,
  },
  // M12 W2: desktop only; on mobile it is reached from My Collection.
  { label: "Wishlist", href: "/collection/wishlist", icon: Heart, inMobileNav: false },
  { label: "Community", href: "/community", icon: Users, inMobileNav: true },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    inMobileNav: false,
  },
  { label: "Messages", href: "/messages", icon: Mail, inMobileNav: false },
  {
    label: "My Profile",
    shortLabel: "Profile",
    href: "/profile",
    icon: UserRound,
    inMobileNav: true,
  },
  { label: "Settings", href: "/settings", icon: Settings, inMobileNav: false },
];

/**
 * UX-5: for a signed-in collector, Home is their collection's overview, so one item, My
 * Collection, opens it (/home) and stands for every collection view (/collection/...); the
 * separate Home and My Collection items would lead to the same collection. Visitors keep the
 * navigation as it was: Home is the public landing page there.
 */
export function navigationFor(signedIn: boolean): readonly NavigationItem[] {
  if (!signedIn) return navigationItems;
  return navigationItems
    .filter((item) => item.href !== "/collection")
    .map((item) => (item.href === "/home" ? { label: "My Collection", shortLabel: "Collection", href: "/home", icon: Library, inMobileNav: true, covers: ["/collection"] } : item));
}

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The one item a path belongs to: the most specific match, so /collection/wishlist is
 * Wishlist, not also My Collection. Among items without a more specific one (the mobile
 * bar has no Wishlist), the parent still matches.
 */
export function activeHref(pathname: string, items: readonly NavigationItem[]): string | null {
  const depth = (item: NavigationItem) => Math.max(-1, ...[item.href, ...(item.covers ?? [])].filter((path) => isActivePath(pathname, path)).map((path) => path.length));
  return items.filter((item) => depth(item) >= 0).sort((a, b) => depth(b) - depth(a))[0]?.href ?? null;
}
