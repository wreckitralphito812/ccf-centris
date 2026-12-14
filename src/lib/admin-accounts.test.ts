import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, isPasswordHash, parseAdminAccounts, parseNewAdmin, sameToken, sessionToken, verifyPassword } from "./admin-accounts";

// Made-up passwords: the real ones live only in ADMIN_ACCOUNTS, as hashes.
test("each admin's password signs in as that admin only", async () => {
  const one = await hashPassword("first-Pass:1!");
  const two = await hashPassword("second+Pass2");
  const accounts = parseAdminAccounts(`Staff One=${one}; Staff Two=${two}`);
  assert.deepEqual(accounts.map((a) => [a.id, a.name]), [
    ["staff-one", "Staff One"],
    ["staff-two", "Staff Two"],
  ]);
  assert.equal(await verifyPassword("first-Pass:1!", accounts[0].hash), true);
  assert.equal(await verifyPassword("first-Pass:1!", accounts[1].hash), false);
  assert.equal(await verifyPassword("second+Pass2", accounts[1].hash), true);
  assert.equal(await verifyPassword("second+pass2", accounts[1].hash), false);
});

test("malformed and duplicate entries are skipped, and an empty value means no admins", async () => {
  const h = await hashPassword("x");
  assert.deepEqual(parseAdminAccounts(undefined), []);
  assert.deepEqual(parseAdminAccounts(""), []);
  assert.equal(parseAdminAccounts(`A=plaintext;B=${h};b=${h}`).length, 1);
});

test("a session token is tied to the admin's current hash", async () => {
  const [a] = parseAdminAccounts(`Staff One=${await hashPassword("old")}`);
  const [changed] = parseAdminAccounts(`Staff One=${await hashPassword("new")}`);
  assert.equal(sameToken(sessionToken(a), sessionToken(a)), true);
  assert.equal(sameToken(sessionToken(a), sessionToken(changed)), false);
});

test("a new admin from the Admins page: a full name and a password typed twice", () => {
  assert.deepEqual(parseNewAdmin({ name: "  Staff   Three ", password: "long-enough-1", again: "long-enough-1" }), {
    ok: true,
    name: "Staff Three",
    id: "staff-three",
  });
  const bad = (name: string, password: string, again = password) => {
    const r = parseNewAdmin({ name, password, again });
    return r.ok ? null : Object.keys(r.errors).sort();
  };
  assert.deepEqual(bad("A", "long-enough-1"), ["name"]);
  assert.deepEqual(bad("Staff; Four", "long-enough-1"), ["name"]);
  assert.deepEqual(bad("Staff Four", "short"), ["password"]);
  assert.deepEqual(bad("Staff Four", "long-enough-1", "long-enough-2"), ["again"]);
  assert.deepEqual(bad("Staff Four", "x".repeat(201)), ["password"]);
});

test("only scrypt hashes pass as stored passwords", async () => {
  assert.equal(isPasswordHash(await hashPassword("long-enough-1")), true);
  for (const v of ["long-enough-1", "scrypt.abc.def", null, undefined, 42]) assert.equal(isPasswordHash(v), false);
});
