import type { Metadata } from "next";
import { AdminHeader, AdminNote, AdminPanel } from "../admin-ui";
import { AddAdminForm, RemoveAdminButton } from "./admin-forms";
import { ADMIN_PASSWORD_MIN } from "@/lib/admin-accounts";
import { adminAccounts, currentAdmin, requireAdmin } from "@/lib/admin-auth";
import { fmtDayLong } from "@/lib/format";
import { hasSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admins" };
export const dynamic = "force-dynamic";

/**
 * Who can sign in to the console (Adrian, 2026-12-14). Admins add and remove
 * each other here instead of asking someone with Vercel access. The ones set
 * in Vercel (ADMIN_ACCOUNTS) are the fallback and are listed but can only be
 * changed there. Nobody can remove themselves, so one admin always remains.
 */
export default async function AdminAdmins() {
  const { readOnly } = await requireAdmin();
  const [admins, me] = await Promise.all([adminAccounts(), currentAdmin()]);
  const canChange = !readOnly && hasSupabase() && me !== null;

  return (
    <div className="space-y-8">
      <AdminHeader
        title="Admins"
        lead="Everyone who can sign in to the admin console. Each admin has their own password, and what they change is logged under their name in the Activity log."
      />

      {!canChange ? (
        <AdminNote>{hasSupabase() ? "Sign in to add or remove admins." : "Not connected to a database."}</AdminNote>
      ) : null}

      <AdminPanel title={`${admins.length} ${admins.length === 1 ? "admin" : "admins"}`}>
        <ul className="divide-y divide-rule">
          {admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[0.92rem]">
              <span>
                <span className="font-semibold text-ink">{a.name}</span>
                {a.id === me?.id ? <span className="text-ink-mute"> (you)</span> : null}
                <span className="text-ink-soft">
                  {" "}
                  ·{" "}
                  {a.source === "vercel"
                    ? "Set in Vercel"
                    : `Added ${a.createdAt ? fmtDayLong(a.createdAt) : ""}${a.createdByName ? ` by ${a.createdByName}` : ""}`}
                </span>
              </span>
              {a.source === "database" && a.id !== me?.id ? <RemoveAdminButton id={a.id} name={a.name} disabled={!canChange} /> : null}
            </li>
          ))}
        </ul>
        <p className="border-t border-hairline px-5 py-3 text-[0.85rem] text-ink-mute">
          Admins set in Vercel are the backup, so the console can always be opened. To remove one of them, ask whoever manages Vercel.
        </p>
      </AdminPanel>

      <AdminPanel title="Add an admin">
        <AddAdminForm disabled={!canChange} minLength={ADMIN_PASSWORD_MIN} />
      </AdminPanel>
    </div>
  );
}
