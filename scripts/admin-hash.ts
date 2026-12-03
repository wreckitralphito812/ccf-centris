/**
 * Prints an ADMIN_ACCOUNTS entry for one admin (2026-12-03):
 *
 *   npm run admin:hash -- "Steve Dumlao" 'the password'
 *
 * Paste the printed line into ADMIN_ACCOUNTS (entries joined with `;`) in
 * Vercel and .env.local. The password itself is never stored anywhere.
 * Quote the password in single quotes so the shell leaves `!` and `$` alone.
 */
import { hashPassword } from "../src/lib/admin-accounts";

const [name, password] = process.argv.slice(2);
if (!name || !password) {
  console.error(`Usage: npm run admin:hash -- "Full Name" 'password'`);
  process.exit(1);
}
if (/[;=]/.test(name)) {
  console.error("The name can't contain ; or =.");
  process.exit(1);
}
hashPassword(password).then((hash) => console.log(`${name}=${hash}`));
