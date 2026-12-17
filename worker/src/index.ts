import { verifyOwner } from "./auth.ts";
import { corsHeaders, parseAllowedOrigins } from "./cors.ts";
import type { Env } from "./env.ts";
import { MAX_IMAGE_BYTES, matchesSignature, parseImageType, readLimited, toBase64 } from "./image.ts";
import { lookup, MAX_LOOKUP_BYTES, parseLookupRequest } from "./lookup.ts";
import { scanCover } from "./mistral.ts";
import { parseSeriesRequest, series } from "./series.ts";
import { UpstreamError } from "./upstream.ts";

interface Deps {
  verify?: typeof verifyOwner;
  fetchImpl?: typeof fetch;
}

interface Reply {
  status: number;
  body: unknown;
}

const fail = (status: number, error: string): Reply => ({ status, body: { error } });

function json({ status, body }: Reply, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

interface Endpoint {
  maxBytes: number;
  tooLarge: string;
  wrongType: string;
  acceptsType(contentType: string | null): boolean;
  /** Runs after authentication, with the body already read and within `maxBytes`. */
  run(bytes: Uint8Array, request: Request, env: Env, fetchImpl?: typeof fetch): Promise<Reply>;
}

const scan: Endpoint = {
  maxBytes: MAX_IMAGE_BYTES,
  tooLarge: "image too large (max 2 MB)",
  wrongType: "unsupported media type (jpeg, png, webp)",
  acceptsType: (contentType) => parseImageType(contentType) !== null,
  async run(bytes, request, env, fetchImpl) {
    const type = parseImageType(request.headers.get("Content-Type"));
    if (!type || bytes.byteLength === 0 || !matchesSignature(bytes, type)) return fail(415, this.wrongType);
    if (!env.MISTRAL_API_KEY) {
      console.error("scan: MISTRAL_API_KEY is not configured");
      return fail(500, "server not configured");
    }
    try {
      return { status: 200, body: await scanCover(env.MISTRAL_API_KEY, env.MISTRAL_MODEL, type, toBase64(bytes), fetchImpl) };
    } catch (err) {
      // UpstreamError messages contain no secrets, no token and no image data.
      console.error(err instanceof UpstreamError ? err.message : "scan: unexpected error");
      return fail(502, "recognition service unavailable");
    }
  },
};

/** An endpoint that takes a small JSON body and asks BN. `parse` returns null for a bad body. */
function catalogue<T>(name: string, expected: string, parse: (bytes: Uint8Array) => T | null, ask: (input: T, fetchImpl?: typeof fetch) => Promise<unknown>): Endpoint {
  return {
    maxBytes: MAX_LOOKUP_BYTES,
    tooLarge: "request too large",
    wrongType: "unsupported media type (application/json)",
    acceptsType: (contentType) => (contentType ?? "").split(";")[0].trim().toLowerCase() === "application/json",
    async run(bytes, _request, _env, fetchImpl) {
      const input = parse(bytes);
      if (input === null) return fail(400, expected);
      try {
        return { status: 200, body: await ask(input, fetchImpl) };
      } catch (err) {
        console.error(err instanceof UpstreamError ? err.message : `${name}: unexpected error`);
        return fail(502, "catalogue unavailable");
      }
    },
  };
}

const ENDPOINTS = new Map<string, Endpoint>([
  ["/scan", scan],
  ["/lookup", catalogue("lookup", "expected 1-5 valid ISBNs", parseLookupRequest, lookup)],
  ["/series", catalogue("series", "expected a valid ISBN", parseSeriesRequest, series)],
]);

export async function handle(request: Request, env: Env, deps: Deps = {}): Promise<Response> {
  const origin = request.headers.get("Origin");
  const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const cors = corsHeaders(origin, allowed);

  // A browser request from a foreign origin: refuse without CORS headers.
  // Requests without Origin (curl, tests) go on; the token is the real gate.
  if (origin && !allowed.has(origin)) return json(fail(403, "forbidden"), {});

  const endpoint = ENDPOINTS.get(new URL(request.url).pathname);
  if (!endpoint) return json(fail(404, "not found"), cors);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json(fail(405, "method not allowed"), { ...cors, Allow: "POST, OPTIONS" });

  // Cheap header checks first, so an oversized upload is refused before anything else is done.
  const declaredLength = Number(request.headers.get("Content-Length") ?? "NaN");
  if (Number.isFinite(declaredLength) && declaredLength > endpoint.maxBytes) return json(fail(413, endpoint.tooLarge), cors);
  if (!endpoint.acceptsType(request.headers.get("Content-Type"))) return json(fail(415, endpoint.wrongType), cors);

  const auth = await (deps.verify ?? verifyOwner)(
    request.headers.get("Authorization"),
    env.FIREBASE_PROJECT_ID,
    env.OWNER_UID,
  );
  if (!auth.ok) return json(fail(auth.status, auth.status === 401 ? "unauthorized" : "forbidden"), cors);

  const bytes = await readLimited(request.body, endpoint.maxBytes);
  if (!bytes) return json(fail(413, endpoint.tooLarge), cors);
  return json(await endpoint.run(bytes, request, env, deps.fetchImpl), cors);
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  },
};
