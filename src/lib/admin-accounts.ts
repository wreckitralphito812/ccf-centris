import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Admin accounts (2026-12-03), from `ADMIN_ACCOUNTS` and, since 2026-12-14,
 * the `admin_accounts` table. Kept free of Next
 * imports so the hash script and tests can use it.
 *
 * Format: entries separated by `;`, each `Display Name=scrypt.<salt hex>.<hash hex>`,
 * e.g. `Steve Dumlao=scrypt.ab12….9f3c…;Cariza Mendoza=scrypt.…`. Dots, not
 * `$`, so `.env` files don't try to expand the hash.
 */

export interface AdminAccount {
  /** Stable id from the name ("steve-dumlao"); goes in the cookie and the log. */
  id: string;
  name: string;
  hash: string;
}

const KEYLEN = 32;

/** A stored password: `scrypt.<32 hex salt>.<64 hex hash>`. The database checks the same shape (0023). */
export const isPasswordHash = (v: unknown): v is string => typeof v === "string" && /^scrypt\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(v);

/** Password rules for admins added in the console (2026-12-14). */
export const ADMIN_PASSWORD_MIN = 10;
export const ADMIN_PASSWORD_MAX = 200;

/**
 * Checks a new admin from the Admins page: a name and a password typed twice.
 * Returns field errors, or the clean name and its id.
 */
export function parseNewAdmin(input: { name: string; password: string; again: string }):
  | { ok: true; name: string; id: string }
  | { ok: false; errors: Partial<Record<"name" | "password" | "again", string>> } {
  const name = input.name.replace(/\s+/g, " ").trim();
  const errors: Partial<Record<"name" | "password" | "again", string>> = {};
  if (name.length < 2 || name.length > 80 || !adminIdFor(name)) errors.name = "Type their full name.";
  else if (/[;=]/.test(name)) errors.name = "The name can't have ; or = in it.";
  if (input.password.length < ADMIN_PASSWORD_MIN) errors.password = `At least ${ADMIN_PASSWORD_MIN} characters.`;
  else if (input.password.length > ADMIN_PASSWORD_MAX) errors.password = `At most ${ADMIN_PASSWORD_MAX} characters.`;
  else if (input.password !== input.again) errors.again = "The two passwords don't match.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, name, id: adminIdFor(name).slice(0, 80).replace(/-$/, "") };
}

export const adminIdFor = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function parseAdminAccounts(raw: string | undefined): AdminAccount[] {
  const out: AdminAccount[] = [];
  for (const entry of (raw ?? "").split(";")) {
    const eq = entry.lastIndexOf("=");
    if (eq < 1) continue;
    const name = entry.slice(0, eq).trim();
    const hash = entry.slice(eq + 1).trim();
    const id = adminIdFor(name);
    if (!id || !isPasswordHash(hash)) {
      if (entry.trim()) console.error(`ADMIN_ACCOUNTS: skipped a malformed entry for "${name || "?"}"`);
      continue;
    }
    if (out.some((a) => a.id === id)) {
      console.error(`ADMIN_ACCOUNTS: "${name}" is listed twice; the first one counts`);
      continue;
    }
    out.push({ id, name, hash });
  }
  return out;
}

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFC"), salt, KEYLEN, (err, key) => (err ? reject(err) : resolve(key))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt.${salt.toString("hex")}.${(await derive(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, saltHex, hashHex] = stored.split(".");
  if (!saltHex || !hashHex) return false;
  const key = await derive(password, Buffer.from(saltHex, "hex"));
  const want = Buffer.from(hashHex, "hex");
  return key.length === want.length && timingSafeEqual(key, want);
}

/** The cookie's proof for this admin: changes whenever their hash does. */
export function sessionToken(admin: AdminAccount): string {
  return createHmac("sha256", admin.hash).update(`admin-session:${admin.id}`).digest("hex");
}

/** Constant-time string compare for tokens. */
export function sameToken(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
