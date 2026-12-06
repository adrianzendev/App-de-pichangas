import { test } from "node:test";
import assert from "node:assert/strict";
import { USER_STATUSES, isAccountActive } from "../shared/status";
import { insertUserSchema } from "../shared/schema";

test("solo la cuenta activa (o sin estado) puede operar", () => {
  assert.deepEqual(USER_STATUSES.filter(isAccountActive), ["active"]);
  assert.equal(isAccountActive(null), true);
  assert.equal(isAccountActive(undefined), true);
});

test("el esquema rechaza un estado de usuario que no existe", () => {
  const base = { name: "Ana", email: "ana@pichangas.test" };
  assert.equal(insertUserSchema.safeParse({ ...base, status: "suspended" }).success, true);
  assert.equal(insertUserSchema.safeParse({ ...base, status: "suspendido" }).success, false);
});
