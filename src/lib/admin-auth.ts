import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { type AdminAccount, isPasswordHash, parseAdminAccounts, sameToken, sessionToken, verifyPassword } from "@/lib/admin-accounts";
import { hasSupabase, supabaseAdmin } from "@/lib/supabase/server";

/**
 * The admin gate (2026-12-03). Each admin has their own password, so every
 * change made in the console is logged under a name (`lib/admin-audit.ts`).
 * This replaced the one shared `ADMIN_ACCESS_CODE`, which couldn't say who
 * did what.
 *
 * Admins come from two places, both holding scrypt hashes of passwords, never
 * the passwords:
 * - the `admin_accounts` table (migration 0023, since 2026-12-14), which
 *   signed-in admins manage at /admin/admins;
 * - `ADMIN_ACCOUNTS` in Vercel (`npm run admin:hash` makes an entry), the
 *   fallback: it works even when the table is empty or can't be read, so
 *   nobody is locked out. It wins if a name is in both.
 * With neither, `/admin` renders read-only on seed data and locks on a real
 * database, and mutations refuse.
 *
 * The cookie holds `<admin id>.<HMAC keyed by that admin's hash>`: it names
 * the admin, can't be forged without the hash, and stops working as soon as
 * that admin's password changes or they're removed. httpOnly + sameSite=lax.
 */

export const ADMIN_COOKIE = "admin_session";

export type { AdminAccount };

const ENV_ACCOUNTS = parseAdminAccounts(process.env.ADMIN_ACCOUNTS);

/** An admin, with where they're set up: only database admins can be removed in the console. */
export interface ConsoleAdmin extends AdminAccount {
  source: "vercel" | "database";
  createdAt: string | null;
  createdByName: string | null;
}

/**
 * Every admin: the ADMIN_ACCOUNTS ones first, then the database ones. Read
 * once per request. A database error leaves just the ADMIN_ACCOUNTS admins.
 */
export const adminAccounts = cache(async (): Promise<ConsoleAdmin[]> => {
  const out: ConsoleAdmin[] = ENV_ACCOUNTS.map((a) => ({ ...a, source: "vercel", createdAt: null, createdByName: null }));
  if (!hasSupabase()) return out;
  try {
    const { data, error } = await supabaseAdmin()
      .from("admin_accounts")
      .select("id, name, password_hash, created_at, created_by_name")
      .order("created_at");
    if (error) {
      console.error("adminAccounts: couldn't read admin_accounts; using ADMIN_ACCOUNTS only", error.message);
      return out;
    }
    for (const r of data ?? []) {
      if (out.some((a) => a.id === r.id) || !isPasswordHash(r.password_hash)) continue;
      out.push({ id: r.id, name: r.name, hash: r.password_hash, source: "database", createdAt: r.created_at, createdByName: r.created_by_name });
    }
  } catch (err) {
    console.error("adminAccounts: couldn't read admin_accounts; using ADMIN_ACCOUNTS only", err);
  }
  return out;
});

export async function isAdminConfigured(): Promise<boolean> {
  return (await adminAccounts()).length > 0;
}

/** Every admin, by name, for the activity page's filter. */
export async function adminRoster(): Promise<{ id: string; name: string }[]> {
  return (await adminAccounts()).map(({ id, name }) => ({ id, name }));
}

/** The admin whose password this is, or null. Checks every account so timing says nothing. */
export async function adminForPassword(password: string): Promise<AdminAccount | null> {
  let found: AdminAccount | null = null;
  for (const a of await adminAccounts()) if ((await verifyPassword(password, a.hash)) && !found) found = a;
  return found;
}

export function sessionCookieFor(admin: AdminAccount): string {
  return `${admin.id}.${sessionToken(admin)}`;
}

/** The admin signed in on this request, or null. */
export async function currentAdmin(): Promise<{ id: string; name: string } | null> {
  const accounts = await adminAccounts();
  if (!accounts.length) return null;
  const value = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const admin = accounts.find((a) => a.id === value.slice(0, dot));
  if (!admin || !sameToken(value.slice(dot + 1), sessionToken(admin))) return null;
  return { id: admin.id, name: admin.name };
}

/** True if the current request carries a valid admin cookie. */
export async function isAdmin(): Promise<boolean> {
  return (await currentAdmin()) !== null;
}

/**
 * The read-only console without admins is only for seed data (2026-12-03).
 * With a real database and no admins it showed members' phone numbers and
 * emails to anyone, so the console locks instead.
 */
export async function adminLocked(): Promise<boolean> {
  return hasSupabase() && !(await isAdminConfigured());
}

/**
 * Whether this request may see the console's data: a signed-in admin, or
 * anyone on a seed-data preview with no admins set up. For `/admin` itself,
 * which can't redirect to itself; every other page uses requireAdmin().
 */
export async function canViewAdmin(): Promise<boolean> {
  if (!(await isAdminConfigured())) return !hasSupabase();
  return isAdmin();
}

/**
 * Call at the top of every `/admin/**` page and mutating admin action. The
 * layout hiding a page does not stop it running or its data reaching the
 * browser (Next sends each route segment on its own), so each page must check.
 * Redirects to `/admin` (which renders the sign-in form inline) when admins
 * are configured but nobody is signed in, or when the console is locked.
 * On a seed-data preview with no admins, returns `{ readOnly: true }`.
 */
export async function requireAdmin(): Promise<{ readOnly: boolean }> {
  if (await adminLocked()) redirect("/admin");
  if (!(await isAdminConfigured())) return { readOnly: true };
  if (await isAdmin()) return { readOnly: false };
  redirect("/admin");
}
