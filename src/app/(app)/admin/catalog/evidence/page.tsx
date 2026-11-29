import { ClipboardList, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AdminFrame, AdminShell, linkClass, param } from "@/components/admin/admin-frame";
import { Callout, Pager } from "@/components/admin/batch-review";
import { StatusPill } from "@/components/admin/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { requireAdminSection } from "@/features/admin/queries";
import { type EvidenceWorkItem, listReleasesNeedingEvidence } from "@/features/evidence/queries";

export const metadata: Metadata = {
  title: "Releases needing evidence",
};

/**
 * M18b 4B-1d: published releases whose physical evidence doesn't attest them as they are now,
 * so they can't take exact copies (copies already on them stay). From each, an editor attests
 * the evidence again, records new evidence for another editor to accept, or excludes the release
 * through the existing exclusion. Nothing here changes a release or a copy.
 */

const STATES: Record<EvidenceWorkItem["state"], { label: string; detail: string; tone: "warning" | "problem" | "neutral" }> = {
  stale: { label: "Evidence outdated", detail: "Its accepted evidence is for an earlier revision: the release changed since. Attest it again, or record new evidence.", tone: "warning" },
  withdrawn: { label: "Evidence withdrawn", detail: "Its accepted evidence was withdrawn. Record new evidence, or exclude the release.", tone: "problem" },
  pending: { label: "Evidence pending", detail: "Evidence is recorded and waits for another editor to accept it.", tone: "warning" },
  none: { label: "No evidence", detail: "Published before evidence was required, or its evidence was removed. Record evidence for it.", tone: "neutral" },
};

function line(item: EvidenceWorkItem) {
  const region = item.region === "unknown" ? "Region unknown" : item.region.toUpperCase();
  return [item.platform, region, item.edition_name, item.variant_name, item.product_code].filter(Boolean).join(" · ");
}

async function WorklistView({ searchParams }: { searchParams: PageProps<"/admin/catalog/evidence">["searchParams"] }) {
  const search = await searchParams;
  const after = param(search.after);
  const { access } = await requireAdminSection("/admin/catalog/evidence", "editor");
  const list = await listReleasesNeedingEvidence(after);

  return (
    <AdminFrame access={access} current="catalog" title="Releases needing evidence">
      <p className="text-sm">
        <Link href="/admin/catalog" className={linkClass}>
          Submissions
        </Link>{" "}
        <Link href="/admin/catalog/search?kind=releases" className={linkClass}>
          Catalog records
        </Link>
      </p>
      <p className="text-sm text-muted-foreground">Published releases whose physical evidence doesn&apos;t attest them as they are now. They stay published; they can&apos;t take exact copies.</p>
      <Callout title="Accepting evidence takes another editor">
        Nobody accepts evidence they recorded or supplied, or for a release they created or submitted. Collectors&apos; copies on these releases are never changed.
      </Callout>
      {!list ? (
        <EmptyState icon={PlugZap} title="The worklist isn't available">
          It can&apos;t be loaded right now. Try again later.
        </EmptyState>
      ) : !list.items.length ? (
        <EmptyState icon={ClipboardList} title={after ? "No more here" : "Nothing here"}>
          Every published release has accepted evidence for its current revision.
        </EmptyState>
      ) : (
        <section aria-labelledby="worklist-title" className="flex flex-col gap-3">
          <h2 id="worklist-title" className="sr-only">
            Releases needing evidence
          </h2>
          <ol className="flex flex-col gap-2">
            {list.items.map((item) => (
              <li key={item.id} data-evidence-work={item.id} data-evidence-state={item.state}>
                <article aria-labelledby={`w-${item.id}`} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <h3 id={`w-${item.id}`} className="text-sm font-semibold text-pretty">
                      <Link href={`/admin/catalog/releases/${item.id}#evidence`} className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring">
                        {item.game?.title ?? "Release"} · {line(item)}
                      </Link>
                    </h3>
                    <StatusPill tone={STATES[item.state].tone}>{STATES[item.state].label}</StatusPill>
                  </header>
                  <p className="text-xs text-muted-foreground">
                    {STATES[item.state].detail} Revision {item.revision}. {item.copies === 1 ? "1 collector copy" : `${item.copies} collector copies`} on it.
                  </p>
                </article>
              </li>
            ))}
          </ol>
          <Pager first={after ? "/admin/catalog/evidence" : null} next={list.next_after ? `/admin/catalog/evidence?after=${list.next_after}` : null} />
        </section>
      )}
    </AdminFrame>
  );
}

export default function EvidenceWorklistPage({ searchParams }: PageProps<"/admin/catalog/evidence">) {
  return (
    <AdminShell>
      <WorklistView searchParams={searchParams} />
    </AdminShell>
  );
}
