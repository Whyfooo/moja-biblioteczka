import { verifyOwner } from "./auth.ts";
import { corsHeaders, parseAllowedOrigins } from "./cors.ts";
import type { Env } from "./env.ts";
import { MAX_IMAGE_BYTES, matchesSignature, parseImageType, readLimited, toBase64 } from "./image.ts";
import { scanCover } from "./mistral.ts";
import { UpstreamError } from "./upstream.ts";

function json(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors },
  });
}

export async function handle(request: Request, env: Env, deps: { verify?: typeof verifyOwner; fetchImpl?: typeof fetch } = {}): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const cors = corsHeaders(origin, allowed);

  // A browser request from a foreign origin: refuse without CORS headers.
  // Requests without Origin (curl, tests) go on; the token is the real gate.
  if (origin && !allowed.has(origin)) return json(403, { error: "forbidden" }, {});

  if (url.pathname !== "/scan") return json(404, { error: "not found" }, cors);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") {
    return json(405, { error: "method not allowed" }, { ...cors, Allow: "POST, OPTIONS" });
  }

  // Cheap header checks first, so an oversized upload is refused before anything else is done.
  const declaredLength = Number(request.headers.get("Content-Length") ?? "NaN");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    return json(413, { error: "image too large (max 2 MB)" }, cors);
  }
  const type = parseImageType(request.headers.get("Content-Type"));
  if (!type) return json(415, { error: "unsupported media type (jpeg, png, webp)" }, cors);

  const auth = await (deps.verify ?? verifyOwner)(
    request.headers.get("Authorization"),
    env.FIREBASE_PROJECT_ID,
    env.OWNER_UID,
  );
  if (!auth.ok) return json(auth.status, { error: auth.status === 401 ? "unauthorized" : "forbidden" }, cors);

  const bytes = await readLimited(request.body, MAX_IMAGE_BYTES);
  if (!bytes) return json(413, { error: "image too large (max 2 MB)" }, cors);
  if (bytes.byteLength === 0 || !matchesSignature(bytes, type)) {
    return json(415, { error: "unsupported media type (jpeg, png, webp)" }, cors);
  }

  if (!env.MISTRAL_API_KEY) {
    console.error("scan: MISTRAL_API_KEY is not configured");
    return json(500, { error: "server not configured" }, cors);
  }

  try {
    const result = await scanCover(env.MISTRAL_API_KEY, env.MISTRAL_MODEL, type, toBase64(bytes), deps.fetchImpl);
    return json(200, result, cors);
  } catch (err) {
    // UpstreamError messages contain no secrets, no token and no image data.
    console.error(err instanceof UpstreamError ? err.message : "scan: unexpected error");
    return json(502, { error: "recognition service unavailable" }, cors);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  },
};
