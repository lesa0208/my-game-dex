import { Search } from "lucide-react";
import Form from "next/form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * UX-4: a search of the collector's own copies by title, from outside the list: a plain GET
 * form to /collection, the list's own search, so it works without JavaScript and lands on the
 * list's results with its filters, sort and pages.
 */
export function CollectionSearch({ className }: { className?: string }) {
  return (
    <Form action="/collection" role="search" aria-label="Your collection" className={cn("flex gap-2", className)} data-collection-search="">
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          name="q"
          maxLength={100}
          aria-label="Search your collection by title"
          placeholder="Search your collection"
          className="h-10 bg-card pl-9 dark:bg-card"
        />
      </div>
      <Button type="submit" variant="secondary" size="lg" className="h-10 px-4">
        Search
      </Button>
    </Form>
  );
}
