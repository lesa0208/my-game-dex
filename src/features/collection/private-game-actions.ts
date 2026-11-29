"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { signInHref } from "@/features/auth/redirect";

import { claimErrorMessage, latestAcquisitionDate, readCopyDetails } from "./details";
import { collectionHref, copyHref, readCollectionParams } from "./list-params";
import {
  addPrivateGame,
  addPrivateGameCopy,
  getMyCopyClaimedGame,
  linkPrivateGameToCatalog,
  linkPrivateGameWikidata,
  type PrivateCopyClaim,
  removePrivateGame,
  setPrivateCopyClaim,
  updatePrivateGame,
} from "./private-games";
import { UUID, uuidv7 } from "./uuid";

/**
 * M19 Phase 1: the forms for private games. The owner is always the session's user; the
 * database functions check the account, the game's owner and every value again. A private
 * game creates nothing in the catalog and no task for anyone.
 */

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function claimOf(formData: FormData): PrivateCopyClaim {
  return {
    region_code: field(formData, "region") || null,
    edition_kind: field(formData, "edition_kind") || null,
    edition_name: field(formData, "edition_name").trim() || null,
  };
}

function backOf(formData: FormData) {
  return readCollectionParams(new URLSearchParams([...formData.entries()].filter((e): e is [string, string] => typeof e[1] === "string")));
}

function withNotice(href: string, notice: string, hash = "") {
  return `${href}${href.includes("?") ? "&" : "?"}notice=${notice}${hash}`;
}

export type AddPrivateGameState = {
  status: "idle" | "error" | "signed_out" | "existing";
  message: string | null;
  /** The id the form sends next. */
  itemId: string;
  /** The owner's private game with the same title on the same platform, when there is one. */
  existingId: string | null;
};

/**
 * "Add a Private Game": the title and platform, and optionally what the owner knows about
 * their copy. The form carries the copy's UUIDv7 from the render, so a double click or retry
 * gets the same copy back. If the owner already has this game on this platform, nothing is
 * added and the form offers "Add another copy" of it instead (mode "copy"). An addition opens
 * the new copy's page.
 */
export async function addPrivateGameFromForm(state: AddPrivateGameState, formData: FormData): Promise<AddPrivateGameState> {
  const itemId = field(formData, "item_id");
  const read = readCopyDetails((name) => field(formData, name), [], latestAcquisitionDate());
  if ("error" in read) return { ...state, status: "error", message: read.error, itemId };
  const claim = claimOf(formData);

  if (field(formData, "mode") === "copy") {
    const privateGameId = field(formData, "private_game_id");
    const outcome = await addPrivateGameCopy({ itemId, privateGameId, claim, details: read.details });
    if (!outcome.ok) {
      if (outcome.reason === "signed_out") return { ...state, status: "signed_out", message: "Sign in to add to your collection.", itemId };
      return { ...state, status: "error", message: outcome.message, itemId: outcome.renewId ? uuidv7() : itemId };
    }
    refresh();
    redirect(`/collection/${outcome.data.itemId}?notice=private_copy_added`);
  }

  const outcome = await addPrivateGame({ itemId, title: field(formData, "title"), platformId: field(formData, "platform_id"), claim, details: read.details });
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") return { ...state, status: "signed_out", message: "Sign in to add to your collection.", itemId };
    return { ...state, status: "error", message: outcome.message, itemId: outcome.renewId ? uuidv7() : itemId, existingId: null };
  }
  if (outcome.data.existing || !outcome.data.itemId) {
    // The owner already has it: nothing is added, and its record (any Wikidata item too) stays as it is.
    return { status: "existing", message: null, itemId, existingId: outcome.data.privateGameId };
  }
  // M19 Phase 2: the Wikidata item chosen in "Search other sources", recorded on the game this
  // request created (or its retry). Optional: if it can't be recorded, the game is still added.
  const wikidataId = field(formData, "wikidata_id");
  if (wikidataId) await linkPrivateGameWikidata(outcome.data.privateGameId, wikidataId);
  refresh();
  redirect(`/collection/${outcome.data.itemId}?notice=private_added`);
}

export type PrivateGameFormState = {
  status: "idle" | "error";
  message: string | null;
  /** The game form only: what was sent, kept when the move still needs confirming, so the form keeps it. */
  sent?: { title: string; platformId: string; confirm: boolean };
};

/**
 * Renames a private game or moves it to another platform, from one of its copies' pages. A
 * move sends `confirm_copies`, the number of copies the owner ticked to confirm; the
 * database refuses the move unless it is exactly how many the game has now. Refused, the page
 * is refreshed so the form shows the current number.
 */
export async function changePrivateGame(_state: PrivateGameFormState, formData: FormData): Promise<PrivateGameFormState> {
  const itemId = field(formData, "item_id");
  const back = backOf(formData);
  if (!UUID.test(itemId)) return { status: "error", message: "This copy isn't in your collection any more." };
  const confirm = field(formData, "confirm_copies");
  const confirmCopies = /^[1-9]\d{0,5}$/.test(confirm) ? Number(confirm) : null;
  const sent = { title: field(formData, "title"), platformId: field(formData, "platform_id"), confirm: false };
  const outcome = await updatePrivateGame(field(formData, "private_game_id"), sent.title, sent.platformId, confirmCopies);
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") redirect(signInHref(copyHref(itemId, back)));
    refresh();
    return { status: "error", message: outcome.message, sent: { ...sent, confirm: true } };
  }
  refresh();
  redirect(withNotice(copyHref(itemId, back), outcome.data.changed ? "private_game" : "identity_same"));
}

/**
 * M19 Phase 3: links the private game to the catalog game the owner chose and confirmed, with
 * the number of copies they were shown. Opens the same copy, now a copy of the catalog game.
 * A repeat of a link that already happened (a double click, a retry) opens it the same way.
 */
export async function linkPrivateGameFromForm(_state: PrivateGameFormState, formData: FormData): Promise<PrivateGameFormState> {
  const itemId = field(formData, "item_id");
  const back = backOf(formData);
  if (!UUID.test(itemId)) return { status: "error", message: "This copy isn't in your collection any more." };
  const gameId = field(formData, "game_id");
  if (!UUID.test(gameId)) return { status: "error", message: "Choose the catalog game it is." };
  if (field(formData, "confirm") !== "yes") return { status: "error", message: "Confirm that this is your game and that its copies should move." };
  const confirm = field(formData, "confirm_copies");
  const outcome = await linkPrivateGameToCatalog(field(formData, "private_game_id"), gameId, /^[1-9]\d{0,5}$/.test(confirm) ? Number(confirm) : 0);
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") redirect(signInHref(copyHref(itemId, back)));
    // Already linked to this game by an earlier request: the same answer as that one's.
    if (outcome.message === claimErrorMessage("private game unavailable").text && (await getMyCopyClaimedGame(itemId)) === gameId) {
      refresh();
      redirect(withNotice(copyHref(itemId, back), "private_linked"));
    }
    refresh();
    return { status: "error", message: outcome.message };
  }
  refresh();
  redirect(withNotice(copyHref(itemId, back), "private_linked"));
}

/** Sets one private copy's region and edition. */
export async function changePrivateCopyClaim(_state: PrivateGameFormState, formData: FormData): Promise<PrivateGameFormState> {
  const itemId = field(formData, "item_id");
  const back = backOf(formData);
  if (!UUID.test(itemId)) return { status: "error", message: "This copy isn't in your collection any more." };
  const outcome = await setPrivateCopyClaim(itemId, claimOf(formData));
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") redirect(signInHref(copyHref(itemId, back)));
    return { status: "error", message: outcome.message };
  }
  refresh();
  redirect(withNotice(copyHref(itemId, back), outcome.data.changed ? "identity" : "identity_same"));
}

/** Adds another copy of a private game from one of its copies' pages, then opens it to edit. */
export async function addAnotherPrivateCopy(_state: PrivateGameFormState, formData: FormData): Promise<PrivateGameFormState> {
  const fromItem = field(formData, "from_item");
  const back = backOf(formData);
  const outcome = await addPrivateGameCopy({
    itemId: field(formData, "item_id"),
    privateGameId: field(formData, "private_game_id"),
    claim: { region_code: null, edition_kind: null, edition_name: null },
    details: {},
  });
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") redirect(signInHref(UUID.test(fromItem) ? copyHref(fromItem, back) : "/collection"));
    return { status: "error", message: outcome.message };
  }
  refresh();
  redirect(withNotice(`/collection/${outcome.data.itemId}?edit=1`, "private_copy_added", "#edit"));
}

/** Removes a private game and every copy of it, after the owner confirms. */
export async function removePrivateGameFromForm(_state: PrivateGameFormState, formData: FormData): Promise<PrivateGameFormState> {
  const back = backOf(formData);
  if (field(formData, "confirm") !== "yes") return { status: "error", message: "Tick the box to confirm you want to remove the game and every copy of it." };
  const outcome = await removePrivateGame(field(formData, "private_game_id"));
  if (!outcome.ok) {
    if (outcome.reason === "signed_out") redirect(signInHref("/collection"));
    if (outcome.message !== "This private game isn't in your collection any more.") return { status: "error", message: outcome.message };
  }
  refresh();
  redirect(collectionHref(back, "private_removed"));
}
