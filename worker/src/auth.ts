import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Public keys Google uses to sign Firebase Auth ID tokens (JWK format).
const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

// Module scope: jose caches the key set per isolate and refetches when a new `kid` appears.
let remoteKeys: JWTVerifyGetKey | undefined;
function firebaseKeys(): JWTVerifyGetKey {
  remoteKeys ??= createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  return remoteKeys;
}

export type AuthResult = { ok: true } | { ok: false; status: 401 | 403 };

export function bearerToken(header: string | null): string | null {
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header ?? "");
  return match ? match[1] : null;
}

/**
 * Accepts only a valid Firebase ID token (RS256, Google signature, iss/aud = project, not expired)
 * whose subject is the library owner. `keys` is injectable for tests.
 */
export async function verifyOwner(
  authorization: string | null,
  projectId: string,
  ownerUid: string,
  keys: JWTVerifyGetKey = firebaseKeys(),
): Promise<AuthResult> {
  const token = bearerToken(authorization);
  if (!token || !projectId || !ownerUid) return { ok: false, status: 401 };
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      requiredClaims: ["sub", "exp", "iat"],
      clockTolerance: 30,
    });
    if (typeof payload.sub !== "string" || payload.sub === "") return { ok: false, status: 401 };
    if (payload.sub !== ownerUid) return { ok: false, status: 403 };
    return { ok: true };
  } catch {
    // Deliberately no details (and never the token) in logs or responses.
    return { ok: false, status: 401 };
  }
}
