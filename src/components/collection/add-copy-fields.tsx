"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Field, Grade, type PieceField, selectClassName } from "@/components/collection/copy-fields";
import { Input } from "@/components/ui/input";
import { COMPLETENESS, componentField, NOT_RECORDED } from "@/features/collection/details";
import { cn } from "@/lib/utils";

/**
 * UX-3: a new copy's details, as every add form shows them (quick add, step by step, private
 * games). Completeness and overall condition are in view; everything else is under a collapsed
 * "Additional details", and every field stays optional and starts at "Not recorded".
 *
 * A part's condition is offered only when the completeness says the copy can have it, by the
 * same rules readCopyDetails and the database check: a loose copy has no box or manual, a
 * sealed copy's cartridge, disc and manual can't be graded, and a copy complete in box has its
 * box. A field that's hidden isn't sent, so it stays unrecorded.
 *
 * Storage location isn't asked when adding (it stays on the edit form, with what's stored).
 */
export function AddCopyFields({
  mediumLabel,
  pieces,
  currencies,
  defaultCurrency,
  maxDate,
  before,
}: {
  mediumLabel: string;
  /** The release's listed pieces, when the copy is linked to one. */
  pieces: Omit<PieceField, "value">[];
  currencies: { code: string; name: string }[];
  defaultCurrency: string | null;
  maxDate: string;
  /** Optional fields of the flow's own, first in "Additional details". */
  before?: ReactNode;
}) {
  const [completeness, setCompleteness] = useState("");
  const select = useRef<HTMLSelectElement>(null);

  // The add forms clear themselves after an addition: the shown parts follow.
  useEffect(() => {
    const form = select.current?.form;
    if (!form) return;
    const reset = () => setCompleteness("");
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);

  const hasBox = completeness !== "loose";
  const gradedInside = completeness !== "sealed";
  const hasManual = completeness !== "loose" && gradedInside;

  return (
    <>
      <fieldset className="flex flex-col gap-3" data-copy-main="">
        <legend className="mb-1 text-sm font-semibold">Your copy</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="completeness" label="Completeness">
            <select
              ref={select}
              id="completeness"
              name="completeness"
              value={completeness}
              onChange={(event) => setCompleteness(event.target.value)}
              className={selectClassName}
            >
              <option value="">{NOT_RECORDED}</option>
              {COMPLETENESS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Grade id="overall_condition" label="Overall condition" absent={false} value={null} />
        </div>
      </fieldset>

      <details className="group rounded-xl border border-white/[0.08] [&_summary::-webkit-details-marker]:hidden" data-additional-details="">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-sm font-medium outline-none select-none focus-visible:ring-3 focus-visible:ring-ring">
          Additional details <span className="font-normal text-muted-foreground">(optional)</span>
          <ChevronDown aria-hidden="true" className="ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="flex flex-col gap-5 border-t border-white/[0.07] p-3.5">
          {before}

          {gradedInside || hasBox ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold">Condition of each part</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {gradedInside ? <Grade id="media_condition" label={`${mediumLabel} condition`} absent={false} value={null} /> : null}
                {hasBox ? <Grade id="box_condition" label="Box or case condition" absent={completeness !== "complete" && completeness !== "sealed"} value={null} /> : null}
                {hasManual ? <Grade id="manual_condition" label="Manual condition" absent value={null} /> : null}
              </div>
            </fieldset>
          ) : null}

          {pieces.length ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold">Pieces listed for this edition</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {pieces.map((piece, index) => (
                  <Field
                    key={`${piece.kind}-${piece.label}`}
                    id={componentField(index)}
                    label={piece.quantity && piece.quantity > 1 ? `${piece.quantity} × ${piece.label}` : piece.label}
                  >
                    <select id={componentField(index)} name={componentField(index)} defaultValue="" className={selectClassName}>
                      <option value="">{NOT_RECORDED}</option>
                      <option value="included">Included</option>
                      <option value="missing">Missing</option>
                    </select>
                  </Field>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-semibold">Purchase and notes</legend>
            <p className="-mt-1 text-xs text-muted-foreground">Only you can see these.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="purchase_price" label="Price paid">
                <Input id="purchase_price" name="purchase_price" inputMode="decimal" autoComplete="off" placeholder="0.00" className="h-10" />
              </Field>
              <Field id="currency" label="Currency">
                <select id="currency" name="currency" defaultValue={defaultCurrency ?? ""} className={selectClassName}>
                  <option value="">Choose a currency</option>
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="acquired_on" label="Acquired on">
                <Input id="acquired_on" name="acquired_on" type="date" min="1970-01-01" max={maxDate} className="h-10" />
              </Field>
            </div>
            <Field id="notes" label="Notes">
              <textarea id="notes" name="notes" maxLength={5000} rows={3} className={cn(selectClassName, "h-auto py-2")} />
            </Field>
          </fieldset>
        </div>
      </details>
    </>
  );
}
