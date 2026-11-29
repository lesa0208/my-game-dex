import type { ExpectedCopy } from "./types";
import { UUID } from "./uuid";

/**
 * 4B-1c: the copy as the owner saw it when the form was rendered, from its hidden field. Only its
 * shape is checked here; the database compares it with the copy itself and refuses a copy that
 * changed meanwhile ("copy changed"), so a forged value can't change anything it shouldn't.
 */
export function readExpectedCopy(value: string): ExpectedCopy | null {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const keys = Object.keys(parsed).sort().join(",");
    const text = (v: unknown) => v === null || (typeof v === "string" && v.length <= 200);
    if (keys === "release_id" && typeof parsed.release_id === "string" && UUID.test(parsed.release_id)) return { release_id: parsed.release_id };
    if (
      keys === "edition_kind,edition_name,game_id,platform_id,region_code" &&
      typeof parsed.game_id === "string" && UUID.test(parsed.game_id) &&
      typeof parsed.platform_id === "string" && UUID.test(parsed.platform_id) &&
      text(parsed.region_code) && text(parsed.edition_kind) && text(parsed.edition_name)
    ) {
      return parsed as ExpectedCopy;
    }
    return null;
  } catch {
    return null;
  }
}
