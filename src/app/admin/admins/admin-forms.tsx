"use client";

import { useActionState, useEffect, useRef } from "react";
import { addAdmin, removeAdmin, type AdminAccountResult } from "@/app/actions/admin-accounts";
import { cx } from "@/components/ui";
import { keepForm } from "@/lib/keep-form";

const INPUT = "calm-input min-h-11 w-full px-3.5 text-[0.95rem] text-ink";
const LABEL = "block text-[0.88rem] font-semibold text-ink";
const SUBMIT =
  "btn-press min-h-11 rounded-lg bg-clay px-5 text-[0.95rem] font-semibold text-paper-bright transition-colors hover:bg-clay-deep disabled:opacity-50";

function FieldError({ text }: { text?: string }) {
  return text ? <p className="mt-1 text-[0.85rem] font-semibold text-sky">{text}</p> : null;
}

/** A name and a password typed twice. Cleared once the admin is added, so the password doesn't sit on screen. */
export function AddAdminForm({ disabled, minLength }: { disabled: boolean; minLength: number }) {
  const [state, action, pending] = useActionState<AdminAccountResult | null, FormData>(addAdmin, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  const err = state?.fieldErrors ?? {};

  return (
    <form ref={form} action={action} onSubmit={keepForm(action)} className="space-y-5 p-5">
      <label className="block max-w-md">
        <span className={LABEL}>Full name</span>
        <input name="name" required maxLength={80} autoComplete="off" disabled={disabled} className={cx(INPUT, "mt-1.5")} />
        <FieldError text={err.name} />
      </label>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>Their password</span>
          <input
            name="password"
            type="password"
            required
            minLength={minLength}
            maxLength={200}
            autoComplete="new-password"
            disabled={disabled}
            className={cx(INPUT, "mt-1.5")}
          />
          <FieldError text={err.password} />
        </label>
        <label className="block">
          <span className={LABEL}>Type it again</span>
          <input name="again" type="password" required maxLength={200} autoComplete="new-password" disabled={disabled} className={cx(INPUT, "mt-1.5")} />
          <FieldError text={err.again} />
        </label>
      </div>
      <p className="text-[0.85rem] text-ink-mute">
        At least {minLength} characters. Only a scrambled copy is saved, so nobody can look it up later. Give it to them in person or by private message.
      </p>
      <button type="submit" disabled={pending || disabled} className={SUBMIT}>
        {pending ? "Adding…" : "Add admin"}
      </button>
      {state && (state.message || state.formError) ? (
        <p role={state.ok ? "status" : "alert"} className={cx("text-[0.92rem] font-semibold", state.ok ? "text-moss" : "text-sky")}>
          {state.ok ? state.message : state.formError}
        </p>
      ) : null}
    </form>
  );
}

export function RemoveAdminButton({ id, name, disabled }: { id: string; name: string; disabled: boolean }) {
  return (
    <form
      action={removeAdmin}
      onSubmit={(e) => {
        if (!confirm(`Remove ${name} as an admin? They'll be signed out and can't sign in again.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={disabled} className="label text-ink-mute transition-colors hover:text-sky disabled:opacity-50">
        Remove
      </button>
    </form>
  );
}
