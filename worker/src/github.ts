import { toBase64 } from "./image.ts";
import type { ImageFile } from "./store.ts";
import { UpstreamError } from "./upstream.ts";

const API = "https://api.github.com";
const BRANCH = "main";
const TIMEOUT_MS = 10_000;
/** How many times the commit is built when somebody else moves the branch in the meantime. */
const MAX_TRIES = 3;
// Not the owner's address: the history of the repository is public.
const AUTHOR = { name: "Skaner", email: "skaner@biblioteczka.invalid" };

/** The token is wrong, expired or has no access to the repository. */
export class StorageRefused extends UpstreamError {}

/** GitHub asks to slow down. */
export class StorageBusy extends UpstreamError {
  readonly retryAfter: number;
  constructor(retryAfter: number) {
    super("github: rate limit");
    this.retryAfter = retryAfter;
  }
}

const MAX_WAIT_S = 3600;

/** Seconds to wait after a rate limit answer, or null when the answer is not about a limit. */
async function waitTime(response: Response): Promise<number | null> {
  if (response.status !== 403 && response.status !== 429) return null;
  const clamp = (seconds: number) => Math.min(MAX_WAIT_S, Math.max(1, Math.ceil(seconds)));
  const after = Number(response.headers.get("retry-after") ?? "NaN");
  if (Number.isFinite(after)) return clamp(after);
  if (response.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(response.headers.get("x-ratelimit-reset") ?? "NaN");
    return Number.isFinite(reset) ? clamp(reset - Date.now() / 1000) : 60;
  }
  if (response.status === 429) return 60;
  const text = await response.text().catch(() => "");
  return /rate limit/i.test(text) ? 60 : null;
}

/** The branch has moved since it was read. */
class Moved extends Error {}

function client(token: string, repo: string, fetchImpl: typeof fetch) {
  return async function call(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await fetchImpl(`${API}/repos/${repo}/git/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "cloudflare-worker", // GitHub refuses requests without one
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new UpstreamError("github: network error or timeout");
    }
    if (!response.ok) {
      const wait = await waitTime(response);
      if (wait !== null) throw new StorageBusy(wait);
      // A fine-grained token without access to the repository gets 404.
      if ([401, 403, 404].includes(response.status)) throw new StorageRefused(`github: HTTP ${response.status}`);
      if (method === "PATCH" && [409, 422].includes(response.status)) throw new Moved();
      throw new UpstreamError(`github: HTTP ${response.status}`);
    }
    try {
      return (await response.json()) as Record<string, unknown>;
    } catch {
      throw new UpstreamError("github: invalid JSON");
    }
  };
}

function sha(value: unknown): string {
  const found = (value as { sha?: unknown } | undefined)?.sha;
  if (typeof found !== "string" || !/^[0-9a-f]{40,64}$/.test(found)) throw new UpstreamError("github: unexpected answer");
  return found;
}

/**
 * Stores all files in one commit: everything or nothing. Returns false when the repository already had them, so repeating a batch is safe.
 * GitHub does not allow parallel writes, so the requests go one after another. `dry` only checks that the repository can be reached.
 */
export async function commitFiles(
  files: ImageFile[],
  { token, repo, dry = false, fetchImpl = fetch }: { token: string; repo: string; dry?: boolean; fetchImpl?: typeof fetch },
): Promise<boolean> {
  const call = client(token, repo, fetchImpl);
  const readHead = async () => {
    const parent = sha((await call("GET", `ref/heads/${BRANCH}`)).object);
    return { parent, baseTree: sha((await call("GET", `commits/${parent}`)).tree) };
  };
  let head = await readHead();
  if (dry) return false;

  const tree: { path: string; mode: string; type: string; sha: string }[] = [];
  for (const file of files) {
    const blob = await call("POST", "blobs", { content: toBase64(file.bytes), encoding: "base64" });
    tree.push({ path: file.path, mode: "100644", type: "blob", sha: sha(blob) });
  }

  for (let attempt = 1; ; attempt++) {
    const newTree = sha(await call("POST", "trees", { base_tree: head.baseTree, tree }));
    if (newTree === head.baseTree) return false;
    const commit = sha(await call("POST", "commits", {
      message: `images: ${files.length}`, tree: newTree, parents: [head.parent], author: AUTHOR, committer: AUTHOR,
    }));
    try {
      await call("PATCH", `refs/heads/${BRANCH}`, { sha: commit, force: false });
      return true;
    } catch (error) {
      if (!(error instanceof Moved)) throw error;
      if (attempt === MAX_TRIES) throw new UpstreamError("github: the branch keeps moving");
      head = await readHead();
    }
  }
}
