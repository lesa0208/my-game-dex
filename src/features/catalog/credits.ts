/**
 * Catalog data completion: a game's developers, publishers and genres on Game Details, field by
 * field. IGDB's list when it has one (it's the richer, reviewed match); else the names Wikidata's
 * stored record gives for that field; else nothing. Never mixed within a field, each credited to
 * its source, and game-level only: neither says who published a particular physical edition.
 *
 * Wikidata's record stores item ids (Q…); they're shown only once resolved into a name. An id
 * without a name is left out, never displayed as one. No server-only imports, so it's unit-tested.
 */

export type CreditSource = "igdb" | "wikidata";
export type CreditField = "developers" | "publishers" | "genres";
export type Credit = { items: string[]; source: CreditSource };
export type GameCredits = Record<CreditField, Credit | null>;

/** The stored Wikidata facts of one game, as the read returns them: item ids. */
export type WikidataFactIds = { gameId: string; wikidataId: string; developers: string[]; publishers: string[]; genres: string[] };

/** Wikidata's facts for Game Details: names only, ready to show, and the item they come from. */
export type WikidataFacts = { gameId: string; wikidataId: string; url: string; developers: string[]; publishers: string[]; genres: string[] };

export const CREDIT_FIELDS: readonly CreditField[] = ["developers", "publishers", "genres"];
const ITEM = /^Q[1-9][0-9]{0,11}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITS: Record<CreditField, number> = { developers: 8, publishers: 8, genres: 12 };

const itemIds = (value: unknown, limit: number) =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && ITEM.test(v)))].slice(0, limit) : [];

/** Parses get_game_wikidata_facts' rows; anything unexpected is dropped, never guessed. */
export function parseWikidataFactRows(rows: unknown): WikidataFactIds[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row): WikidataFactIds[] => {
    if (typeof row !== "object" || row === null) return [];
    const r = row as Record<string, unknown>;
    if (typeof r.game_id !== "string" || !UUID.test(r.game_id) || typeof r.wikidata_id !== "string" || !ITEM.test(r.wikidata_id)) return [];
    return [{ gameId: r.game_id, wikidataId: r.wikidata_id, developers: itemIds(r.developers, LIMITS.developers), publishers: itemIds(r.publishers, LIMITS.publishers), genres: itemIds(r.genres, LIMITS.genres) }];
  });
}

/** Every id a game's facts name, sorted (a stable key for the cached label lookup). */
export function factItemIds(facts: WikidataFactIds): string[] {
  return [...new Set(CREDIT_FIELDS.flatMap((f) => facts[f]))].sort();
}

/** A name fit to show: trimmed, not empty, not an id, of a sensible length. */
function label(value: string | undefined): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text && text.length <= 120 && !ITEM.test(text) ? text : null;
}

/**
 * The facts with names. Genres read as Wikidata's lower-case labels ("platform game"), so the
 * first letter is capitalised; names are otherwise as Wikidata gives them. Duplicate names collapse.
 */
export function resolveWikidataFacts(facts: WikidataFactIds, labels: Record<string, string>): WikidataFacts {
  const names = (ids: string[], genre = false) => [
    ...new Set(
      ids.flatMap((id) => {
        const name = label(labels[id]);
        if (!name) return [];
        return [genre ? name.charAt(0).toLocaleUpperCase("en") + name.slice(1) : name];
      }),
    ),
  ];
  return {
    gameId: facts.gameId,
    wikidataId: facts.wikidataId,
    url: `https://www.wikidata.org/wiki/${facts.wikidataId}`,
    developers: names(facts.developers),
    publishers: names(facts.publishers),
    genres: names(facts.genres, true),
  };
}

/** Field by field: IGDB's list if it has one, else Wikidata's, else none. */
export function gameCredits(igdb: Pick<Record<CreditField, string[]>, CreditField> | null, wikidata: Pick<WikidataFacts, CreditField> | null): GameCredits {
  const pick = (field: CreditField): Credit | null => {
    if (igdb?.[field].length) return { items: igdb[field], source: "igdb" };
    if (wikidata?.[field].length) return { items: wikidata[field], source: "wikidata" };
    return null;
  };
  return { developers: pick("developers"), publishers: pick("publishers"), genres: pick("genres") };
}
