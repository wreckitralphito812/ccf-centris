import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { type AdminAccount, parseAdminAccounts, sameToken, sessionToken, verifyPassword } from "@/lib/admin-accounts";

/**
 * The admin gate (2026-12-03). Each admin has their own password, so every
 * change made in the console is logged under a name (`lib/admin-audit.ts`).
 * This replaced the one shared `ADMIN_ACCESS_CODE`, which couldn't say who
 * did what.
 *
 * `ADMIN_ACCOUNTS` lists the admins with scrypt hashes of their passwords,
 * never the passwords (`npm run admin:hash` makes one). When it's unset,
 * `/admin` renders read-only and mutations refuse.
 *
 * The cookie holds `<admin id>.<HMAC keyed by that admin's hash>`: it names
 * the admin, can't be forged without the hash, and stops working as soon as
 * that admin's password changes or they're removed. httpOnly + sameSite=lax.
 */

export const ADMIN_COOKIE = "admin_session";

export type { AdminAccount };

const ACCOUNTS = parseAdminAccounts(process.env.ADMIN_ACCOUNTS);

export function isAdminConfigured(): boolean {
  return ACCOUNTS.length > 0;
}

/** Every configured admin, by name, for the activity page's filter. */
export function adminRoster(): { id: string; name: string }[] {
  return ACCOUNTS.map(({ id, name }) => ({ id, name }));
}

/** The admin whose password this is, or null. Checks every account so timing says nothing. */
export async function adminForPassword(password: string): Promise<AdminAccount | null> {
  let found: AdminAccount | null = null;
  for (const a of ACCOUNTS) if ((await verifyPassword(password, a.hash)) && !found) found = a;
  return found;
}

export function sessionCookieFor(admin: AdminAccount): string {
  return `${admin.id}.${sessionToken(admin)}`;
}

/** The admin signed in on this request, or null. */
export async function currentAdmin(): Promise<{ id: string; name: string } | null> {
  if (!ACCOUNTS.length) return null;
  const value = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const admin = ACCOUNTS.find((a) => a.id === value.slice(0, dot));
  if (!admin || !sameToken(value.slice(dot + 1), sessionToken(admin))) return null;
  return { id: admin.id, name: admin.name };
}

/** True if the current request carries a valid admin cookie. */
export async function isAdmin(): Promise<boolean> {
  return (await currentAdmin()) !== null;
}

/**
 * Call at the top of every `/admin/**` page and mutating admin action.
 * Redirects to `/admin` (which renders the sign-in form inline) when admins
 * are configured but nobody is signed in. When none are configured, returns
 * `{ readOnly: true }` so pages can render read-only.
 */
export async function requireAdmin(): Promise<{ readOnly: boolean }> {
  if (!ACCOUNTS.length) return { readOnly: true };
  if (await isAdmin()) return { readOnly: false };
  redirect("/admin");
}
