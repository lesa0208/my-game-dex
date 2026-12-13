import { SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageLayout } from "@/components/layout/page-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

// V5.7: the title of a 404 rendered whole (src/proxy.ts); one shown inside the app takes the page's own title.
export const metadata: Metadata = { title: "Game not found" };

export default function GameNotFound() {
  return (
    <PageLayout>
      <div className="p-4 md:p-0">
        <EmptyState
          icon={SearchX}
          title="Game not found"
          heading="h1"
          action={
            <Button asChild variant="secondary" size="lg">
              <Link href="/explore">Search the catalog</Link>
            </Button>
          }
        >
          This game isn&apos;t in the published catalog. It may have moved, or not be published yet.
        </EmptyState>
      </div>
    </PageLayout>
  );
}
