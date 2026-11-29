// Catalog data completion: developers, publishers and genres on Game Details, field by field
// (IGDB's, else Wikidata's stored facts, named), and the parsing of the Wikidata read.
import assert from "node:assert/strict";
import { test } from "node:test";

import { factItemIds, gameCredits, parseWikidataFactRows, resolveWikidataFacts } from "./credits.ts";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const row = (over = {}) => ({ game_id: A, wikidata_id: "Q1971610", developers: ["Q28828152"], publishers: ["Q122741"], genres: ["Q828322", "Q27670585"], ...over });
const LABELS = { Q28828152: "Novotrade International", Q122741: "Sega", Q828322: "platform game", Q27670585: "puzzle video game" };

test("the read's rows: valid item ids only, each once, within the limits; a malformed row is dropped", () => {
  const [facts] = parseWikidataFactRows([row({ developers: ["Q1", "Q1", "Q0", "not", 5, null, "Q2"], genres: Array.from({ length: 20 }, (_, i) => `Q${i + 10}`) })]);
  assert.deepEqual(facts.developers, ["Q1", "Q2"]);
  assert.equal(facts.genres.length, 12);
  assert.deepEqual(parseWikidataFactRows([row({ game_id: "x" }), row({ wikidata_id: "Pikachu" }), null, "row"]), []);
  assert.deepEqual(parseWikidataFactRows(null), []);
  assert.deepEqual(parseWikidataFactRows({ error: "x" }), []);
});

test("ids become names; an id without a name is left out, never shown as a name", () => {
  const [facts] = parseWikidataFactRows([row({ developers: ["Q28828152", "Q404"], publishers: ["Q405"] })]);
  const resolved = resolveWikidataFacts(facts, { ...LABELS, Q405: "Q405", Q406: "" });
  assert.deepEqual(resolved.developers, ["Novotrade International"]);
  assert.deepEqual(resolved.publishers, [], "a label that is itself an id is not a name");
  assert.ok(!JSON.stringify(resolved.developers).includes("Q404"));
  assert.equal(resolved.url, "https://www.wikidata.org/wiki/Q1971610");
});

test("genres read with a capital letter; names are otherwise Wikidata's own, duplicates collapsed", () => {
  const [facts] = parseWikidataFactRows([row({ developers: ["Q1", "Q2"] })]);
  const resolved = resolveWikidataFacts(facts, { ...LABELS, Q1: "id Software", Q2: "id Software" });
  assert.deepEqual(resolved.genres, ["Platform game", "Puzzle video game"]);
  assert.deepEqual(resolved.developers, ["id Software"], "a company's own casing is kept");
});

test("one game's facts never answer for another", () => {
  const rows = parseWikidataFactRows([row(), row({ game_id: B, wikidata_id: "Q2", developers: ["Q9"], publishers: [], genres: [] })]);
  const b = rows.find((r) => r.gameId === B);
  assert.deepEqual(b.developers, ["Q9"]);
  assert.deepEqual(b.publishers, [], "B's missing publishers stay missing, not A's");
  assert.deepEqual(factItemIds(b), ["Q9"]);
});

test("the label lookup's key is stable: every id of the game, sorted, once", () => {
  const [facts] = parseWikidataFactRows([row({ developers: ["Q5", "Q3"], publishers: ["Q3"], genres: ["Q4"] })]);
  assert.deepEqual(factItemIds(facts), ["Q3", "Q4", "Q5"]);
  assert.ok(factItemIds(parseWikidataFactRows([row({ genres: Array.from({ length: 30 }, (_, i) => `Q${i + 100}`) })])[0]).length <= 28, "at most 8 + 8 + 12 ids: one request");
});

test("IGDB first, field by field; Wikidata only fills a field IGDB has nothing for", () => {
  const wikidata = { developers: ["Novotrade International"], publishers: ["Sega"], genres: ["Platform game"] };
  const both = gameCredits({ developers: ["Novotrade"], publishers: [], genres: ["Adventure"] }, wikidata);
  assert.deepEqual(both.developers, { items: ["Novotrade"], source: "igdb" }, "IGDB's developer is kept");
  assert.deepEqual(both.publishers, { items: ["Sega"], source: "wikidata" }, "no IGDB publisher: Wikidata's");
  assert.deepEqual(both.genres, { items: ["Adventure"], source: "igdb" }, "never mixed within a field");
  assert.deepEqual(gameCredits(null, wikidata).developers, { items: ["Novotrade International"], source: "wikidata" }, "no IGDB record: Wikidata's");
});

test("nothing recorded: nothing shown, never invented", () => {
  assert.deepEqual(gameCredits(null, null), { developers: null, publishers: null, genres: null });
  assert.deepEqual(gameCredits({ developers: [], publishers: [], genres: [] }, { developers: [], publishers: [], genres: [] }), { developers: null, publishers: null, genres: null });
});
