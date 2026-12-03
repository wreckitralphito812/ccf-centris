import assert from "node:assert/strict";
import test from "node:test";

import { hashPassword, parseAdminAccounts, sameToken, sessionToken, verifyPassword } from "./admin-accounts";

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
