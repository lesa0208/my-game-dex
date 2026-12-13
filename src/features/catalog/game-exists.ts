/**
 * V5.7: whether a game's page has a game to show, for the proxy, which answers a real 404 when it
 * hasn't. The page can't: with Cache Components its static shell is sent, with a 200, before the page
 * has read anything.
 *
 * It asks the page's own function, as anon, with the publishable key: the same rule decides (published,
 * with a public platform; a merged game or a link by id counts, the page redirects it), so an
 * unpublished, withdrawn or excluded game is missing here exactly when its page says "Game not found",
 * and the answer says nothing more than that page does.
 *
 * Page loads only (see isGamePageLoad). Anything but a clear "no such game" (the catalog not
 * configured, slow or failing) is not "missing": the page renders and says so itself.
 */
const GAME_PAGE = /^\/games\/([^/]+)(?:\/add)?$/;
const TIMEOUT_MS = 2000;

/** The slug (or id) a game page's address names, or null when the address isn't a game page's. */
export function gamePageSlug(pathname: string): string | null {
  const match = GAME_PAGE.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/**
 * A document load: a browser's (Sec-Fetch-Dest: document) or a client that sends no such header (a
 * crawler, curl). Not the app's own navigations and prefetches (Sec-Fetch-Dest: empty), which show the
 * page's not-found state without a document status, so they cost no extra read.
 */
export function isGamePageLoad(method: string, secFetchDest: string | null): boolean {
  return (method === "GET" || method === "HEAD") && (secFetchDest === null || secFetchDest === "document");
}

export async function gameIsMissing(slug: string): Promise<boolean> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/get_release_picker`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_game: slug, p_platform: null, p_region: null, p_release: null }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok && (await response.json()) === null;
  } catch {
    return false;
  }
}
