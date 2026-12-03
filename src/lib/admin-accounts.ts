import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Admin accounts from `ADMIN_ACCOUNTS` (2026-12-03), kept free of Next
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
    if (!id || !/^scrypt\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(hash)) {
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
