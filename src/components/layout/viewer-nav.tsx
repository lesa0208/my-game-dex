import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { getCurrentViewer } from "@/features/account/queries";

// UX-5: the main navigation for whoever is signed in (navigationFor), read with the same cached
// session read as the account menu. If it can't be read, the visitors' navigation is shown: it
// links to nothing private.
async function signedIn() {
  return Boolean(await getCurrentViewer().catch(() => null));
}

export async function ViewerSidebarNav() {
  return <SidebarNav signedIn={await signedIn()} />;
}

export async function ViewerMobileNav() {
  return <MobileNav signedIn={await signedIn()} />;
}
