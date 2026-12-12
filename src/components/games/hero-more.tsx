"use client";

import { Heart, ListChecks, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { showGameWishlist } from "@/components/wishlist/show-wishlist";

/**
 * M17b: the hero's "More" menu. "Wishlist options…" opens the My Copies tab at the Your wishlist
 * section with its add form open (a platform, a region or one edition, priority, completeness and
 * note). "Add step by step" opens the step-by-step add on the page's platform, with the page's
 * edition chosen when there is one. V5.6: it stays once the game is owned (UX-7 hid it then), so the
 * step-by-step flow is always one menu away; the hero's "Add another copy" is the quick add.
 * Nothing here adds or wishes by itself.
 */
export function HeroMore({ stepByStepHref, stepByStepLabel, title }: { stepByStepHref: string; stepByStepLabel: string; title: string }) {
  // Opening the wishlist moves focus to its form: the menu must not take it back to its button as it closes.
  const toWishlist = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="secondary" size="icon" className="size-10 shrink-0" aria-label={`More for ${title}`} data-action="more">
          <MoreHorizontal aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64"
        onCloseAutoFocus={(event) => {
          // Focus goes to the form once the menu has closed (closing would otherwise drop it to the page).
          if (toWishlist.current) {
            event.preventDefault();
            showGameWishlist({ openForm: true });
          }
          toWishlist.current = false;
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            toWishlist.current = true;
            showGameWishlist({ openForm: true });
          }}
        >
          <Heart aria-hidden="true" />
          Wishlist options…
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={stepByStepHref}>
            <ListChecks aria-hidden="true" />
            {stepByStepLabel}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
