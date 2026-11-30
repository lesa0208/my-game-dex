import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CATALOG_TAG } from "./queries";

/**
 * M17a: platform facts for Explore and the Systems pages (each manufacturer and release year),
 * read as anon from the public platform records and cached like the rest of the public catalog.
 */

async function publicRows<T>(path: string): Promise<T[] | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const rows: T[] = [];
  // PostgREST answers at most its row limit at a time; read in ranges until a short page.
  for (let from = 0; from < 20000; from += 1000) {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}`, "Range-Unit": "items" },
    });
    if (!response.ok) return null;
    const page: unknown = await response.json().catch(() => null);
    if (!Array.isArray(page)) return null;
    rows.push(...(page as T[]));
    if (page.length < 1000) return rows;
  }
  return rows;
}

/** Each platform's manufacturer, as the catalog's platform record names it, by slug. */
export async function getPlatformMakers(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const rows = await publicRows<{ slug: string; manufacturer: string | null }>("platforms?select=slug,manufacturer");
  return Object.fromEntries((rows ?? []).filter((r) => r.manufacturer).map((r) => [r.slug, r.manufacturer as string]));
}

/** Each platform's release year, as the catalog's platform record has it, by slug (M17b). */
export async function getPlatformYears(): Promise<Record<string, number>> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const rows = await publicRows<{ slug: string; released_year: number | null }>("platforms?select=slug,released_year");
  return Object.fromEntries((rows ?? []).filter((r) => typeof r.released_year === "number").map((r) => [r.slug, r.released_year as number]));
}
