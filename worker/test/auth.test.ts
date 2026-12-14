import { test } from "node:test";
import assert from "node:assert/strict";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { verifyOwner } from "../src/auth.ts";

const PROJECT = "test-project";
const OWNER = "owner-uid";

const { privateKey, publicKey } = await generateKeyPair("RS256");
const other = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
const keys = createLocalJWKSet({ keys: [jwk] });

async function token(over: { sub?: string; iss?: string; aud?: string; exp?: number; key?: CryptoKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setSubject(over.sub ?? OWNER)
    .setIssuer(over.iss ?? `https://securetoken.google.com/${PROJECT}`)
    .setAudience(over.aud ?? PROJECT)
    .setIssuedAt(now - 60)
    .setExpirationTime(over.exp ?? now + 3600)
    .sign(over.key ?? privateKey);
}

const check = async (auth: string | null) => verifyOwner(auth, PROJECT, OWNER, keys);

test("owner token accepted", async () => {
  assert.deepEqual(await check(`Bearer ${await token()}`), { ok: true });
});

test("missing / malformed header → 401", async () => {
  assert.deepEqual(await check(null), { ok: false, status: 401 });
  assert.deepEqual(await check("Basic abc"), { ok: false, status: 401 });
  assert.deepEqual(await check("Bearer not-a-jwt"), { ok: false, status: 401 });
});

test("wrong issuer, audience, expired or foreign key → 401", async () => {
  assert.equal((await check(`Bearer ${await token({ iss: "https://securetoken.google.com/other" })}`)).ok, false);
  assert.equal((await check(`Bearer ${await token({ aud: "other" })}`)).ok, false);
  assert.deepEqual(await check(`Bearer ${await token({ exp: Math.floor(Date.now() / 1000) - 120 })}`), { ok: false, status: 401 });
  assert.deepEqual(await check(`Bearer ${await token({ key: other.privateKey })}`), { ok: false, status: 401 });
});

test("valid token of another user → 403", async () => {
  assert.deepEqual(await check(`Bearer ${await token({ sub: "someone-else" })}`), { ok: false, status: 403 });
});

test("HS256 token is rejected (algorithm pinned)", async () => {
  const hs = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(OWNER).setIssuer(`https://securetoken.google.com/${PROJECT}`).setAudience(PROJECT)
    .setIssuedAt().setExpirationTime("1h")
    .sign(new TextEncoder().encode("x".repeat(32)));
  assert.deepEqual(await check(`Bearer ${hs}`), { ok: false, status: 401 });
});
