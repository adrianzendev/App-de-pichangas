import { test } from "node:test";
import assert from "node:assert/strict";
import { emailSchema, loginPasswordSchema, newPasswordSchema } from "../client/src/lib/auth-schemas";
import { EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN } from "../shared/limits";

test("email: formato y largo", () => {
  assert.equal(emailSchema.parse("  ana@pichangas.test "), "ana@pichangas.test");
  for (const bad of ["", "abc", "abc@", "@pichangas.test", `${"a".repeat(EMAIL_MAX)}@pichangas.test`]) {
    assert.equal(emailSchema.safeParse(bad).success, false, bad.slice(0, 20));
  }
});

test("contraseña: minimo al entrar, minimo y maximo al crearla", () => {
  assert.equal(loginPasswordSchema.safeParse("a".repeat(PASSWORD_MIN - 1)).success, false);
  assert.equal(loginPasswordSchema.safeParse("a".repeat(PASSWORD_MAX + 1)).success, true);
  assert.equal(newPasswordSchema.safeParse("a".repeat(PASSWORD_MIN)).success, true);
  assert.equal(newPasswordSchema.safeParse("a".repeat(PASSWORD_MAX + 1)).success, false);
});
