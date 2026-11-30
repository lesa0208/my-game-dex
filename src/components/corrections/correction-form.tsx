"use client";

import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState } from "react";

import { AdminField as Field, adminControl, adminTextarea } from "@/components/admin/form-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excludeGame,
  excludeGameFromForm,
  restoreGameExclusion,
  restoreGameExclusionFromForm,
  restorePairing,
  restorePairingFromForm,
  withdrawPairing,
  withdrawPairingFromForm,
  type CorrectionState,
} from "@/features/corrections/actions";
import { EVIDENCE_MAX, REASON_MAX } from "@/features/corrections/form";

type Action = (state: CorrectionState, formData: FormData) => Promise<CorrectionState>;

function keepOnFailure(action: Action): Action {
  return async (state, formData) => {
    try {
      return await action(state, formData);
    } catch (error) {
      if (error && typeof error === "object" && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw error;
      return { status: "error", message: "We couldn't confirm it was saved. Check your connection and try again." };
    }
  };
}

const ACTIONS = {
  withdraw: { action: keepOnFailure(withdrawPairing), plain: withdrawPairingFromForm },
  "restore-pairing": { action: keepOnFailure(restorePairing), plain: restorePairingFromForm },
  exclude: { action: keepOnFailure(excludeGame), plain: excludeGameFromForm },
  "restore-game": { action: keepOnFailure(restoreGameExclusion), plain: restoreGameExclusionFromForm },
} as const;

/**
 * One catalog correction (CI-4): withdrawing or restoring a pairing, excluding or restoring a
 * game. Every correction needs a staff reason; a game exclusion also needs the evidence and an
 * acknowledgement of its effects. Works without JavaScript: success redirects.
 */
export function CorrectionForm({
  id,
  kind,
  hidden,
  evidence = false,
  acknowledgement,
  submit,
  pending: pendingLabel,
  destructive = false,
}: {
  id: string;
  kind: keyof typeof ACTIONS;
  hidden: Record<string, string>;
  evidence?: boolean;
  acknowledgement?: string;
  submit: string;
  pending: string;
  destructive?: boolean;
}) {
  const { action: run, plain } = ACTIONS[kind];
  const [state, action, pending] = useActionState(run, { status: "idle", message: null });
  return (
    <form
      id={id}
      action={plain}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        startTransition(() => action(new FormData(event.currentTarget)));
      }}
      className="flex flex-col gap-4"
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {evidence ? (
        <Field id={`${id}-evidence`} label="Evidence" hint={`The source the decision rests on and what it says. Kept with the record. Up to ${EVIDENCE_MAX.toLocaleString("en")} characters.`}>
          <textarea id={`${id}-evidence`} name="evidence" required maxLength={EVIDENCE_MAX} rows={3} aria-describedby={`${id}-evidence-hint`} className={adminTextarea} />
        </Field>
      ) : null}
      <Field id={`${id}-reason`} label="Reason, for the record" hint="Kept in the audit log. Only staff see it.">
        <Input id={`${id}-reason`} name="reason" required maxLength={REASON_MAX} autoComplete="off" aria-describedby={`${id}-reason-hint`} className={adminControl} />
      </Field>
      {acknowledgement ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 p-3">
          <input id={`${id}-ack`} name="acknowledge" type="checkbox" value="yes" required className="mt-0.5 size-5 shrink-0 accent-destructive" />
          <label htmlFor={`${id}-ack`} className="text-sm">
            {acknowledgement}
          </label>
        </div>
      ) : null}
      <div>
        <Button type="submit" variant={destructive ? "destructive" : "default"} size="control" aria-disabled={pending || undefined}>
          {pending ? pendingLabel : submit}
        </Button>
      </div>
      <div role="alert" aria-live="assertive">
        {state.status !== "idle" ? (
          <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {state.message}
              {state.status === "stepup" && state.href ? (
                <>
                  {" "}
                  <Link href={state.href} className="underline underline-offset-4">
                    Verify now
                  </Link>
                </>
              ) : null}
            </span>
          </p>
        ) : null}
      </div>
    </form>
  );
}
