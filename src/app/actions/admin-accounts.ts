"use server";

import { revalidatePath } from "next/cache";

import { hashPassword, parseNewAdmin } from "@/lib/admin-accounts";
import { adminAccounts, currentAdmin } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-audit";
import { hasSupabase, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Add and remove admins from the console (Adrian, 2026-12-14), so a new
 * admin doesn't need someone with Vercel access. Only a signed-in admin can
 * do either, and both are logged under their name. Only the password's
 * scrypt hash is saved; the password itself is never stored or logged.
 */

export interface AdminAccountResult {
  ok: boolean;
  message?: string;
  formError?: string;
  fieldErrors?: Partial<Record<"name" | "password" | "again", string>>;
}

async function signedIn() {
  if (!hasSupabase()) return { error: "Not connected to the database." } as const;
  const me = await currentAdmin();
  if (!me) return { error: "Not signed in." } as const;
  return { me } as const;
}

export async function addAdmin(_prev: AdminAccountResult | null, formData: FormData): Promise<AdminAccountResult> {
  const who = await signedIn();
  if ("error" in who) return { ok: false, formError: who.error };

  const parsed = parseNewAdmin({
    name: String(formData.get("name") ?? ""),
    password: String(formData.get("password") ?? ""),
    again: String(formData.get("again") ?? ""),
  });
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.errors };

  const existing = (await adminAccounts()).find((a) => a.id === parsed.id);
  if (existing) return { ok: false, fieldErrors: { name: `${existing.name} is already an admin.` } };

  const { error } = await supabaseAdmin()
    .from("admin_accounts")
    .insert({
      id: parsed.id,
      name: parsed.name,
      password_hash: await hashPassword(String(formData.get("password"))),
      created_by_id: who.me.id,
      created_by_name: who.me.name,
    });
  if (error) {
    console.error("addAdmin failed", error.code, error.message);
    return {
      ok: false,
      formError:
        error.code === "23505"
          ? `${parsed.name} is already an admin.`
          : error.code === "42P01" || error.code === "PGRST205"
            ? "The admins table isn't set up yet (database update 0023)."
            : "Couldn't add them. Try again.",
    };
  }

  await logAdminAction({ action: "admin.added", summary: `Added ${parsed.name} as an admin`, targetType: "admin", targetId: parsed.id });
  revalidatePath("/admin/admins");
  return { ok: true, message: `${parsed.name} is now an admin. Give them their password in person or by private message.` };
}

export async function removeAdmin(formData: FormData): Promise<void> {
  const who = await signedIn();
  if ("error" in who) return;
  const id = String(formData.get("id") ?? "");
  // Not yourself, so there's always at least one admin left who can sign in,
  // and only database admins: ADMIN_ACCOUNTS ones are changed in Vercel.
  if (!id || id === who.me.id) return;
  const admin = (await adminAccounts()).find((a) => a.id === id && a.source === "database");
  if (!admin) return;

  const { error } = await supabaseAdmin().from("admin_accounts").delete().eq("id", id);
  if (error) {
    console.error("removeAdmin failed", error.code, error.message);
    return;
  }
  await logAdminAction({ action: "admin.removed", summary: `Removed ${admin.name} as an admin`, targetType: "admin", targetId: id });
  revalidatePath("/admin/admins");
}
