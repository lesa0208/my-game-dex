import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { isSeedDataEnabled } from "@/config/features";
import { AUTH_COOKIE_OPTIONS, supabaseConfig } from "@/features/auth/cookies";
import { isProtectedPath, signInHref } from "@/features/auth/redirect";
import { selfRegistrationOpen } from "@/features/auth/registration";
import { gameIsMissing, gamePageSlug, isGamePageLoad } from "@/features/catalog/game-exists";
import { bodyTooLarge } from "@/lib/body-limit";

/** A client in Next.js's default htmlLimitedBots list: its pages are rendered whole, without the static shell. */
const HTML_ONLY_CLIENT = "Bingbot";

/**
 * Refreshes the Supabase session before anything renders, following the
 * @supabase/ssr pattern: Server Components can only read cookies, so this is where
 * an expired access token is exchanged and the new cookies are written, both to the
 * request (for this render) and to the response (for the browser).
 *
 * It also sends signed-out visitors on protected pages to sign in. That's an early,
 * optimistic check only: each page and Server Action verifies the session itself.
 */
export async function proxy(request: NextRequest) {
  if (bodyTooLarge(request.method, request.nextUrl.pathname, request.headers.get("content-length"))) {
    return new NextResponse("Payload Too Large", { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  // M16: where self-registration isn't open (this server's own setting), the sign-up page is a
  // real 404 before anything renders. The page and its action check the setting again.
  const path = request.nextUrl.pathname;
  if ((path === "/sign-up" || path.startsWith("/sign-up/")) && !selfRegistrationOpen()) {
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  // V4.6: the design prototypes (/design/...) are served only with sample data. Elsewhere they are a
  // real 404 before anything renders: the pages' own notFound() comes after the app layout has
  // started streaming, so it could only answer 200 with the not-found page (and the page's title).
  // A plain answer, not a rewrite to /_not-found: that rewrite is fetched over HTTP from localhost,
  // which a server bound to another address doesn't answer.
  if ((path === "/design" || path.startsWith("/design/")) && !isSeedDataEnabled) {
    return new NextResponse("Not Found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  // M17b: the step-by-step add moved from the game page to /games/<slug>/add. An old step
  // address (a region or an edition chosen) is sent there, with the same choices; a game
  // page with only a platform or a release stays the game page. Page loads only.
  if ((request.method === "GET" || request.method === "HEAD") && /^\/games\/[a-z0-9][a-z0-9-]*$/.test(path)) {
    const search = request.nextUrl.searchParams;
    if (search.has("region") || search.has("edition")) {
      return NextResponse.redirect(new URL(`${path}/add${request.nextUrl.search}`, request.url), 308);
    }
  }
  const config = supabaseConfig();
  if (!config) return NextResponse.next({ request });

  // V5.7: a game that doesn't exist (or isn't public) is a real 404. The page can't answer it alone: its
  // prerendered shell goes out first, with the shell's own 200, over any status set here. Next.js renders
  // a page without that shell for clients that read only HTML (its htmlLimitedBots), so the page of a
  // missing game is asked for that way: the app's own "Game not found", with this status. Rendering such a
  // page is all the user agent is used for. One catalog read, on a game page's document load only.
  const slug = gamePageSlug(path);
  const missing = slug !== null && isGamePageLoad(request.method, request.headers.get("sec-fetch-dest")) && (await gameIsMissing(slug));
  if (missing) request.headers.set("user-agent", `${request.headers.get("user-agent") ?? ""} ${HTML_ONLY_CLIENT}`.trim());
  const proceed = () => NextResponse.next({ request, ...(missing ? { status: 404 } : {}) });

  let response = proceed();
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = proceed();
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        // No-store headers, so a shared cache never serves one user's cookies to another.
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Nothing may run between creating the client and this call. It verifies the
  // access token and refreshes the session when needed.
  const { data } = await supabase.auth.getClaims();

  // Page loads only (M11a-5): a POST (a Server Action, or the data export) checks the
  // session itself and sends a signed-out request to sign in with a page it can come back
  // to. Redirecting it here would make `next` a POST-only address, which a GET after
  // signing in can't open, and a 307 would re-send the form to the sign-in page.
  const pageLoad = request.method === "GET" || request.method === "HEAD";
  if (pageLoad && !data?.claims?.sub && isProtectedPath(request.nextUrl.pathname)) {
    const target = new URL(signInHref(`${request.nextUrl.pathname}${request.nextUrl.search}`), request.url);
    const redirect = NextResponse.redirect(target);
    // Keep any cookie changes, such as clearing an expired session.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  }

  // Must be the response setAll last built, or the refreshed cookies are lost.
  return response;
}

export const config = {
  // Every page and Server Action, but not static files or images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)"],
};
