/**
 * The physical game cabinet's presets (game-cabinet.tsx). They live here, outside that client
 * module, so a server component can spread them too: a value a server component imports from a
 * "use client" module is a client reference, not the object.
 */

/**
 * V2.3g: the presentation the product owner approved (V2.3d, on the V2.3f frame), as the app's
 * shelves use it: the shells on the wood, a compact title on each, the full title alone on hover
 * and focus. The other presentations stay for the prototype's comparisons only.
 */
export const APPROVED_CABINET = { presentation: "physical", titles: true, details: false } as const;

/**
 * V2.4: the wishlist's cabinet, the approved presentation on a shelf of mixed systems. Each shell
 * stands at its real size relative to the others (no frame), with each wish's own system on its
 * label. The caller marks the wishes the collector already owns a qualifying copy of (`owned`),
 * and the ownership star and the link's words say so.
 */
export const WISHLIST_CABINET = { ...APPROVED_CABINET, frame: null, systemLabel: "", ownedLabel: "you own a copy that meets this wish" } as const;
