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
import { correctionStatusLabel, gameExclusionBlocker } from "@/features/corrections/form";
import { getGameExclusionPreview } from "@/features/corrections/queries";

export const metadata: Metadata = {
  title: "Exclude a game",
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

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n.toLocaleString("en")} ${many}`);

async function ExcludeGameView({ params }: { params: PageProps<"/admin/catalog/games/[id]/exclude">["params"] }) {
  const { id } = await params;
  // Administrators only; staff signed in without their authenticator verify first.
  const path = UUID.test(id) ? `/admin/catalog/games/${id}/exclude` : "/admin/catalog/search";
  const { access } = await requireAdminSection(path, "admin");
  if (!UUID.test(id)) notFound();
  const outcome = await getGameExclusionPreview(id);
  const frame = (title: string, body: ReactNode) => (
    <AdminFrame narrow access={access} current="catalog" title={title}>
      {body}
    </AdminFrame>
  );
  if (!outcome.ok) {
    if (outcome.reason === "refused") notFound();
    return frame(
      "Exclude a game",
      <EmptyState icon={PlugZap} title="This game isn't available">
        It can&apos;t be loaded right now. Try again later.
      </EmptyState>,
    );
  }
  const p = outcome.data;

  return frame(
    `Exclude ${p.title} from the catalog`,
    <article className="flex flex-col gap-4">
      <p>
        <Link href={`/admin/catalog/games/${p.game_id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm text-primary-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to the game record
        </Link>
      </p>
      <p className="text-sm">
        Only for a game identity with no valid physical platform left, for example a different game catalogued under this one. To fix one wrong platform, withdraw that platform instead.
        Nothing is deleted, and another administrator can restore it exactly as it was.
      </p>

      <Section id="exclude-game-effects" title="What excluding it does">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          <li>The game ({correctionStatusLabel(p.status).toLowerCase()}) leaves the catalog: search, Explore and its page no longer show it.</li>
          <li>
            {p.pairings.length
              ? `Its platforms are excluded with it: ${p.pairings.map((x) => `${x.name} (${correctionStatusLabel(x.previous_status).toLowerCase()})`).join(", ")}. Their verifications are kept for a restoration.`
              : "It has no listed platform."}
          </li>
          <li>
            {p.wishlist_entries
              ? `${count(p.wishlist_entries, "wishlist entry", "wishlist entries")} name it. They stay as they are and show the game as unavailable.`
              : "No collector has it on a wishlist."}
          </li>
          <li>
            {p.private_matches
              ? `${count(p.private_matches, "private game is", "private games are")} suggested as a match for it. They stay private and are checked again.`
              : "No private game is matched to it."}
          </li>
          {p.provider_links ? <li>{count(p.provider_links, "provider link stays", "provider links stay")} with it, no longer shown.</li> : null}
        </ul>
      </Section>

      {p.own_record ? (
        <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          You created this game, so another administrator has to decide.
        </p>
      ) : p.blocking.length ? (
        <Section id="exclude-game-blocked" title="It can't be excluded yet">
          <ul className="flex flex-col gap-1.5 text-sm">
            {p.blocking.map((b, i) => (
              <li key={`${b.kind}-${b.id ?? i}`}>{gameExclusionBlocker(b)}</li>
            ))}
          </ul>
        </Section>
      ) : p.status === "published" && !access.recentMfa ? (
        <StepUpNotice path={`/admin/catalog/games/${p.game_id}/exclude`}>Excluding a published game needs a recent verification.</StepUpNotice>
      ) : (
        <Section id="exclude-game-confirm" title="Exclude it">
          <CorrectionForm
            id="exclude-game"
            kind="exclude"
            hidden={{ game_id: p.game_id, token: p.token }}
            evidence
            acknowledgement={`The game and ${p.pairings.length === 1 ? "its platform" : "its platforms"} leave the catalog${p.wishlist_entries ? `, and ${count(p.wishlist_entries, "wishlist entry shows", "wishlist entries show")} it as unavailable` : ""}. Nothing is deleted.`}
            submit="Exclude the game"
            pending="Excluding…"
            destructive
          />
        </Section>
      )}
    </article>,
  );
}

export default function ExcludeGamePage({ params }: PageProps<"/admin/catalog/games/[id]/exclude">) {
  return (
    <AdminShell>
      <ExcludeGameView params={params} />
    </AdminShell>
  );
}
