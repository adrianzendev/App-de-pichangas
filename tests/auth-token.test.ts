// Ejecutar: npx tsx --test tests/auth-token.test.ts
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { verifySupabaseToken, bearerToken } from "../server/auth-token";

const SECRET = "test-secret-con-longitud-suficiente-para-hs256";
const enc = (s: string) => new TextEncoder().encode(s);
const saved = { secret: process.env.SUPABASE_JWT_SECRET, url: process.env.SUPABASE_URL };

beforeEach(() => {
  process.env.SUPABASE_JWT_SECRET = SECRET;
  delete process.env.SUPABASE_URL;
});
afterEach(() => {
  if (saved.secret === undefined) delete process.env.SUPABASE_JWT_SECRET; else process.env.SUPABASE_JWT_SECRET = saved.secret;
  if (saved.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = saved.url;
});

function sign(opts: { sub?: string | null; aud?: string; exp?: string | number; secret?: string; email?: string } = {}) {
  const { sub = "user-123", aud = "authenticated", exp = "1h", secret = SECRET, email = "a@b.com" } = opts;
  const jwt = new SignJWT({ email }).setProtectedHeader({ alg: "HS256" }).setAudience(aud).setIssuedAt().setExpirationTime(exp);
  if (sub) jwt.setSubject(sub);
  return jwt.sign(enc(secret));
}

test("token valido devuelve claims con sub y email", async () => {
  const claims = await verifySupabaseToken(await sign());
  assert.equal(claims?.sub, "user-123");
  assert.equal(claims?.email, "a@b.com");
});

test("token vencido -> null", async () => {
  const past = Math.floor(Date.now() / 1000) - 3600;
  assert.equal(await verifySupabaseToken(await sign({ exp: past })), null);
});

test("firma incorrecta -> null", async () => {
  assert.equal(await verifySupabaseToken(await sign({ secret: "otro-secreto-distinto-también-largo-123456" })), null);
});

test("audiencia distinta de authenticated -> null", async () => {
  assert.equal(await verifySupabaseToken(await sign({ aud: "anon" })), null);
});

test("token sin sub -> null", async () => {
  assert.equal(await verifySupabaseToken(await sign({ sub: null })), null);
});

test("HS256 sin secreto configurado -> null", async () => {
  const token = await sign();
  delete process.env.SUPABASE_JWT_SECRET;
  assert.equal(await verifySupabaseToken(token), null);
});

test("token vacio o basura -> null", async () => {
  assert.equal(await verifySupabaseToken(""), null);
  assert.equal(await verifySupabaseToken("no-es-un-jwt"), null);
});

test("bearerToken: formatos", () => {
  assert.equal(bearerToken("Bearer x"), "x");
  assert.equal(bearerToken("bearer x"), "x");
  assert.equal(bearerToken(undefined), null);
  assert.equal(bearerToken(""), null);
  assert.equal(bearerToken("Basic x"), null);
  assert.equal(bearerToken("Bearer"), null);
  assert.equal(bearerToken("Bearer a b"), null);
});
