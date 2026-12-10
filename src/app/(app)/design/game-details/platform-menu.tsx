"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type MenuPlatform = { slug: string; name: string; href: string; editions: number; current: boolean };

/**
 * V5.2 prototype: every platform of the game in one accessible menu (Radix: a menu button, arrow
 * keys, Escape, focus returned), so a game on fifteen systems keeps a one-line selector. The menu
 * always lists all of them, also those shown as chips, so nothing depends on the screen's width.
 */
export function PlatformMenu({ platforms, title }: { platforms: MenuPlatform[]; title: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="gdx-platform-more" aria-label={`All ${platforms.length} platforms for ${title}`} data-platform-menu="">
          <span aria-hidden="true">All {platforms.length}</span>
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(24rem,70vh)] w-72 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Platforms</DropdownMenuLabel>
        {platforms.map((p) => (
          <DropdownMenuItem key={p.slug} asChild>
            <Link href={p.href} scroll={false} aria-current={p.current ? "true" : undefined} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">{p.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                {p.editions ? `${p.editions} ${p.editions === 1 ? "edition" : "editions"}` : null}
                {p.current ? <Check aria-label="Selected" className="size-4 text-primary-text" /> : null}
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
