import type { CreditSource } from "@/features/catalog/credits";

/** Each source's marker on Game Details: IGDB's violet (as before), Wikidata's teal; the catalog's own is amber. */
export const CREDIT_SOURCE_DOT: Record<CreditSource, string> = { igdb: "bg-primary-text", wikidata: "bg-[rgb(94_201_178)]" };
export const CREDIT_SOURCE_NAME: Record<CreditSource, string> = { igdb: "IGDB", wikidata: "Wikidata" };
