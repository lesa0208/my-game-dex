import { ArrowLeft, PlugZap, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { AdminFrame, AdminShell } from "@/components/admin/admin-frame";
import { StepUpNotice } from "@/components/admin/review-panel";
import { CorrectionForm } from "@/components/corrections/correction-form";
import { EmptyState } from "@/components/shared/empty-state";
import { requireAdminSection } from "@/features/admin/queries";
import { UUID } from "@/features/collection/uuid";
import { correctionStatusLabel } from "@/features/corrections/form";
import { getGameCorrections, getPairingWithdrawalPreview } from "@/features/corrections/queries";

export const metadata: Metadata = {
  title: "Withdraw a platform",
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border bg-card p-4">
      <h2 id={id} className="mb-3 text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function WithdrawView({ params }: { params: PageProps<"/admin/catalog/games/[id]/withdraw/[platformId]">["params"] }) {
  const { id, platformId } = await params;
  const valid = UUID.test(id) && UUID.test(platformId);
  // Catalog editors (D8); staff signed in without their authenticator verify first.
  const path = valid ? `/admin/catalog/games/${id}/withdraw/${platformId}` : "/admin/catalog/search";
  const { access } = await requireAdminSection(path, "editor");
  if (!valid) notFound();
  const [outcome, corrections] = await Promise.all([getPairingWithdrawalPreview(id, platformId), getGameCorrections(id)]);
  const frame = (title: string, body: ReactNode) => (
    <AdminFrame narrow access={access} current="catalog" title={title}>
      {body}
    </AdminFrame>
  );
  if (!outcome.ok || !corrections.ok) {
    if ((!outcome.ok && outcome.reason === "refused") || (!corrections.ok && corrections.reason === "refused")) notFound();
    return frame(
      "Withdraw a platform",
      <EmptyState icon={PlugZap} title="This pairing isn't available">
        It can&apos;t be loaded right now. Try again later.
      </EmptyState>,
    );
  }
  const preview = outcome.data;
  const { game } = corrections.data;
  const platform = corrections.data.pairings.find((p) => p.platform.id === platformId)?.platform;
  if (!platform) notFound();

  return frame(
    `Withdraw ${platform.name} from ${game.title}`,
    <article className="flex flex-col gap-4">
      <p>
        <Link href={`/admin/catalog/games/${game.id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm text-primary-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to the game record
        </Link>
      </p>
      <p className="text-sm">
        For a platform this game never had a physical release on, for example a port that is really a different game, or a version on an add-on such as the Mega-CD or 32X. The
        pairing is kept as excluded, and another editor can restore it to review.
      </p>

      <Section id="withdraw-effects" title="What withdrawing it does">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>
            The {platform.name} pairing ({correctionStatusLabel(preview.status).toLowerCase()}
            {preview.verified ? ", verified" : ""}) leaves the catalog. Its verification is cleared.
          </li>
          <li>The game stays listed on its other platforms.</li>
          <li>
            {preview.claimed_copies
              ? `${preview.claimed_copies === 1 ? "1 collector's claim" : `${preview.claimed_copies.toLocaleString("en")} collectors' claims`} of the game on ${platform.name} stay exactly as they are.`
              : `No collector has claimed the game on ${platform.name}.`}
          </li>
        </ul>
      </Section>

      {preview.last_platform ? (
        <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          This is the game&apos;s last listed platform, so it can&apos;t be withdrawn. If none of its platforms is valid, an administrator can exclude the whole game from its record.
        </p>
      ) : preview.blocking.length ? (
        <Section id="withdraw-blocked" title="It can't be withdrawn yet">
          <ul className="flex flex-col gap-1.5 text-sm">
            {preview.blocking.map((b, i) => (
              <li key={`${b.kind}-${b.id ?? i}`}>
                {b.kind === "release" ? `A physical release on it (${correctionStatusLabel(b.status ?? "").toLowerCase()}). Exclude or move it first.` : "A member's submission of this platform is still open."}
              </li>
            ))}
          </ul>
        </Section>
      ) : !access.recentMfa ? (
        <StepUpNotice path={`/admin/catalog/games/${game.id}/withdraw/${platformId}`}>Withdrawing a platform needs a recent verification.</StepUpNotice>
      ) : (
        <Section id="withdraw-confirm" title="Withdraw it">
          <CorrectionForm
            id="withdraw-pairing"
            kind="withdraw"
            hidden={{ game_id: game.id, platform_id: platformId, revision: String(preview.game_revision) }}
            submit={`Withdraw ${platform.name}`}
            pending="Withdrawing…"
            destructive
          />
        </Section>
      )}
    </article>,
  );
}

export default function WithdrawPage({ params }: PageProps<"/admin/catalog/games/[id]/withdraw/[platformId]">) {
  return (
    <AdminShell>
      <WithdrawView params={params} />
    </AdminShell>
  );
}
