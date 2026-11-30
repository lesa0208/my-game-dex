import Link from "next/link";

import { linkClass } from "@/components/admin/admin-frame";
import { StatusBadge } from "@/components/admin/records";
import { StepUpNotice } from "@/components/admin/review-panel";
import { CorrectionForm } from "@/components/corrections/correction-form";
import type { AdminAccess } from "@/features/admin/queries";
import type { GameCorrections } from "@/features/corrections/queries";
import { formatWhen } from "@/features/submissions/display";

/**
 * Catalog corrections for one game (CI-4): a fallback for exceptional errors in an
 * automation-first catalog. Withdraw a wrong platform pairing (and restore one to review),
 * or, for an administrator, exclude the whole game when no valid platform is left (and
 * restore an exclusion). Every action has its own preview or checks; the database enforces
 * roles, second-person restoration, recent verification and collector safety.
 */
export function CorrectionsSection({ corrections, access, path }: { corrections: GameCorrections; access: AdminAccess; path: string }) {
  const { game, pairings, withdrawals, exclusions } = corrections;
  const open = (game.status === "excluded" && exclusions.find((e) => !e.restored_at)) || null;
  const listed = pairings.filter((p) => p.status !== "excluded");
  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="text-muted-foreground">
        For catalog errors imports can&apos;t fix. Nothing here deletes a record or changes a collector&apos;s copy, claim or wishlist.
      </p>

      <div className="flex flex-col gap-2">
        <h3 className="font-medium">Platforms</h3>
        {listed.length ? (
          <ul className="flex flex-col gap-1.5">
            {listed.map((p) => (
              <li key={p.platform.id} className="flex flex-wrap items-center gap-2">
                {p.platform.name} <StatusBadge status={p.status} />
                {game.status !== "excluded" && game.status !== "merged" ? (
                  <Link href={`${path}/withdraw/${p.platform.id}`} className={linkClass}>
                    Withdraw this platform
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No listed platform.</p>
        )}
      </div>

      {withdrawals.length ? (
        <div className="flex flex-col gap-3">
          <h3 className="font-medium">Withdrawn platforms</h3>
          {withdrawals.map((w) => (
            <div key={w.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <p>
                {w.platform.name}: withdrawn {formatWhen(w.withdrawn_at)}
                {w.by_you ? " by you" : ""}. Reason: {w.reason}
              </p>
              {w.restored_at ? (
                <p className="text-muted-foreground">
                  Restored to review {formatWhen(w.restored_at)}. Reason: {w.restore_reason}
                </p>
              ) : w.pairing_status !== "excluded" ? null : w.by_you ? (
                <p className="text-muted-foreground">You withdrew it, so another editor restores it if it was a mistake.</p>
              ) : !access.recentMfa ? (
                <StepUpNotice path={path}>Restoring a platform needs a recent verification.</StepUpNotice>
              ) : (
                <CorrectionForm
                  id={`restore-pairing-${w.id}`}
                  kind="restore-pairing"
                  hidden={{ game_id: game.id, withdrawal_id: w.id, revision: String(game.revision) }}
                  submit="Restore to review"
                  pending="Restoring…"
                />
              )}
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <h3 className="font-medium">The whole game</h3>
        {open ? (
          <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 p-3">
            <p>
              Excluded {formatWhen(open.excluded_at)}
              {open.by_you ? " by you" : ""}. Evidence: {open.evidence}
            </p>
            <p className="text-muted-foreground">Reason: {open.reason}</p>
            {!access.admin ? (
              <p className="text-muted-foreground">An administrator can restore it.</p>
            ) : open.by_you ? (
              <p className="text-muted-foreground">You excluded it, so another administrator restores it if it was a mistake.</p>
            ) : !access.recentMfa ? (
              <StepUpNotice path={path}>Restoring a game needs a recent verification.</StepUpNotice>
            ) : (
              <CorrectionForm
                id={`restore-game-${open.id}`}
                kind="restore-game"
                hidden={{ game_id: game.id, exclusion_id: open.id, version: String(open.version) }}
                submit="Restore the game"
                pending="Restoring…"
              />
            )}
          </div>
        ) : access.admin && game.status !== "merged" ? (
          <p>
            <Link href={`${path}/exclude`} className={linkClass}>
              Exclude the whole game
            </Link>
            <span className="text-muted-foreground"> Only when no platform is valid, such as a different game catalogued under this one.</span>
          </p>
        ) : (
          <p className="text-muted-foreground">An administrator can exclude the whole game when none of its platforms is valid.</p>
        )}
        {exclusions.filter((e) => e.restored_at).map((e) => (
          <p key={e.id} className="text-muted-foreground">
            Excluded {formatWhen(e.excluded_at)}, restored {formatWhen(e.restored_at as string)}. Reason: {e.restore_reason}
          </p>
        ))}
      </div>
    </div>
  );
}
