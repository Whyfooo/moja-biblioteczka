import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handle } from "../src/index.ts";
import type { Env } from "../src/env.ts";
import { webpSize } from "../src/store.ts";

const env: Env = {
  FIREBASE_PROJECT_ID: "p", OWNER_UID: "u", ALLOWED_ORIGINS: "https://whyfooo.github.io", MISTRAL_MODEL: "m",
  IMAGE_REPO: "biblioteczka-obrazy/obrazy", GITHUB_TOKEN: "secret-token",
};
const A = "a".repeat(20), B = "B".repeat(20);
const allow = async () => ({ ok: true }) as const;

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const chunk = (type: string, data: number[]) => [...ascii(type), ...u32(data.length), ...data, ...(data.length % 2 ? [0] : [])];
/** Only the headers are real: the Worker does not decode pictures. */
function webp(width = 46, height = 800, { extra = [] as number[], seed = 0 } = {}): Uint8Array {
  const frame = chunk("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, width & 255, width >> 8, height & 255, height >> 8, seed, 0]);
  const body = [...ascii("WEBP"), ...frame, ...extra];
  return new Uint8Array([...ascii("RIFF"), ...u32(body.length), ...body]);
}

function form(files: [string, Uint8Array | string, string?][]): FormData {
  const data = new FormData();
  for (const [name, content, type] of files) {
    if (typeof content === "string") data.append(name, content);
    else data.append(name, new Blob([content as Uint8Array<ArrayBuffer>], { type: type ?? "image/webp" }), "x.webp");
  }
  return data;
}

const post = (body: FormData | string, { query = "", type }: { query?: string; type?: string } = {}) =>
  new Request(`https://w.example/images${query}`, {
    method: "POST", body, headers: { Origin: "https://whyfooo.github.io", Authorization: "Bearer x", ...(type && { "Content-Type": type }) },
  });

const hex = (n: number) => n.toString(16).padStart(40, "0");

/** A fake repository. `answer(method, path, count)` may replace an answer; `count` is how many times this call has come before. */
function fakeGithub(answer: (method: string, path: string, count: number) => Response | undefined = () => undefined) {
  const calls: { method: string; path: string; body: any; headers: Headers }[] = [];
  const state = { tree: hex(1), files: new Map<string, string>(), head: hex(100), commits: 0 };
  let pending: Map<string, string>;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const prefix = "https://api.github.com/repos/biblioteczka-obrazy/obrazy/git/";
    assert.ok(url.startsWith(prefix), url);
    const path = url.slice(prefix.length), method = init.method!;
    const body = init.body ? JSON.parse(init.body as string) : null;
    const count = calls.filter((c) => c.method === method && c.path === path).length;
    calls.push({ method, path, body, headers: new Headers(init.headers) });
    const replaced = answer(method, path, count);
    if (replaced) return replaced;
    if (path.startsWith("ref/")) return Response.json({ object: { sha: state.head } });
    if (method === "GET") return Response.json({ tree: { sha: state.tree } });
    if (path === "blobs") return Response.json({ sha: hex(1000 + body.content.length + body.content.charCodeAt(body.content.length - 6)) }, { status: 201 });
    if (path === "trees") {
      pending = new Map([...state.files, ...body.tree.map((t: any) => [t.path, t.sha])]);
      return Response.json({ sha: pending.size === state.files.size ? state.tree : hex(10 + pending.size) }, { status: 201 });
    }
    if (path === "commits") return Response.json({ sha: hex(200 + state.commits) }, { status: 201 });
    state.commits++; state.files = pending; state.tree = hex(10 + pending.size); state.head = body.sha;
    return Response.json({});
  }) as unknown as typeof fetch;
  return { calls, state, fetchImpl };
}

const send = (request: Request, github = fakeGithub(), over: Partial<Env> = {}) =>
  handle(request, { ...env, ...over }, { verify: allow, fetchImpl: github.fetchImpl });

/** Runs `work` and returns everything written to the log. */
async function logged(work: () => Promise<void>): Promise<string> {
  const original = console.error, lines: string[] = [];
  console.error = (...args) => { lines.push(args.join(" ")); };
  try { await work(); } finally { console.error = original; }
  return lines.join("\n");
}

test("a batch is one commit, named by the Worker, with a neutral author", async () => {
  const github = fakeGithub();
  const response = await send(post(form([[`spine.${A}`, webp()], [`cover.${B}`, webp(640, 960)]])), github);
  assert.equal(response.status, 200);
  const answer = await response.json() as any;
  assert.deepEqual([answer.dry, answer.committed, answer.files.map((f: any) => f.name)], [false, true, [`spine.${A}`, `cover.${B}`]]);
  assert.match(answer.files[0].url, new RegExp(`^https://biblioteczka-obrazy\\.github\\.io/obrazy/spines/${A}-[0-9a-f]{12}\\.webp$`));
  assert.match(answer.files[1].url, new RegExp(`/obrazy/covers/${B}-[0-9a-f]{12}\\.webp$`));
  assert.deepEqual(github.calls.map((c) => `${c.method} ${c.path.split("/")[0]}`),
    ["GET ref", "GET commits", "POST blobs", "POST blobs", "POST trees", "POST commits", "PATCH refs"]);
  const commit = github.calls.find((c) => c.path === "commits")!.body;
  assert.match(commit.author.email, /\.invalid$/);
  assert.deepEqual(commit.author, commit.committer);
  assert.equal(github.calls.at(-1)!.body.force, false);
  assert.ok(github.calls.every((c) => c.headers.get("Authorization") === "Bearer secret-token" && c.headers.get("User-Agent")));
});

test("the same batch again: same addresses, no second commit; another picture is another file", async () => {
  const github = fakeGithub();
  const first = await (await send(post(form([[`spine.${A}`, webp()]])), github)).json() as any;
  const again = await (await send(post(form([[`spine.${A}`, webp()]])), github)).json() as any;
  assert.equal(again.committed, false);
  assert.deepEqual(again.files, first.files);
  assert.equal(github.state.commits, 1);
  const other = await (await send(post(form([[`spine.${A}`, webp(46, 800, { seed: 7 })]])), github)).json() as any;
  assert.notEqual(other.files[0].url, first.files[0].url);
  assert.equal(github.state.files.size, 2, "the old file stays");
});

test("dry=1 reads the repository but writes nothing", async () => {
  const github = fakeGithub();
  const answer = await (await send(post(form([[`spine.${A}`, webp()]]), { query: "?dry=1" }), github)).json() as any;
  assert.deepEqual([answer.dry, answer.committed, answer.files.length], [true, false, 1]);
  assert.deepEqual([...new Set(github.calls.map((c) => c.method))], ["GET"]);
});

test("bad files refuse the whole batch before GitHub is asked", async () => {
  const exif = chunk("EXIF", [1, 2, 3, 4]), many = Array.from({ length: 21 }, (_, i) => [`spine.${String(i).padStart(20, "0")}`, webp()] as [string, Uint8Array]);
  const trailing = new Uint8Array([...webp(), ...ascii("<html>")]);
  const good: [string, Uint8Array] = [`spine.${B}`, webp()];
  const cases: [string, [string, Uint8Array | string, string?][], string | undefined][] = [
    ["path in the name", [["spine.../../x", webp()]], undefined],
    ["short ID", [["spine.abc", webp()]], undefined],
    ["unknown kind", [[`html.${A}`, webp()]], undefined],
    ["metadata", [good, [`spine.${A}`, webp(46, 800, { extra: exif })]], `spine.${A}`],
    ["data after the end", [[`spine.${A}`, trailing]], `spine.${A}`],
    ["declared as JPEG", [[`spine.${A}`, webp(), "image/jpeg"]], `spine.${A}`],
    ["HTML called WebP", [[`spine.${A}`, new Uint8Array(ascii("<html></html>"))]], `spine.${A}`],
    ["too high", [[`spine.${A}`, webp(46, 801)]], `spine.${A}`],
    ["cover too wide", [[`cover.${A}`, webp(641, 960)]], `cover.${A}`],
    ["too heavy", [[`spine.${A}`, webp(46, 800, { extra: chunk("ICCP", new Array(150 * 1024).fill(0)) })]], `spine.${A}`],
    ["text field", [[`spine.${A}`, "hello"]], `spine.${A}`],
    ["repeated", [[`spine.${A}`, webp()], [`spine.${A}`, webp()]], `spine.${A}`],
    ["21 files", many, undefined],
  ];
  for (const [name, files, file] of cases) {
    const github = fakeGithub();
    const response = await send(post(form(files)), github);
    assert.equal(response.status, 400, name);
    assert.equal((await response.json() as any).file, file, name);
    assert.equal(github.calls.length, 0, name);
  }
  assert.equal((await send(post("--x--", { type: "multipart/form-data; boundary=x" }))).status, 400, "empty form");
});

test("type, size and login are checked by the common part, GitHub is not asked", async () => {
  const github = fakeGithub();
  assert.equal((await send(post("{}", { type: "application/json" }), github)).status, 415);
  const big = form([[`cover.${A}`, new Uint8Array(2 * 1024 * 1024)]]);
  assert.equal((await send(post(big), github)).status, 413);
  for (const status of [401, 403] as const) {
    const response = await handle(post(form([[`spine.${A}`, webp()]])), env, { verify: async () => ({ ok: false, status }), fetchImpl: github.fetchImpl });
    assert.equal(response.status, status);
  }
  assert.equal(github.calls.length, 0);
});

test("the branch moved in the meantime: built again without force, at most 3 times", async () => {
  const once = fakeGithub((method, _path, count) => (method === "PATCH" && count === 0 ? Response.json({}, { status: 422 }) : undefined));
  assert.equal((await send(post(form([[`spine.${A}`, webp()]])), once)).status, 200);
  assert.equal(once.calls.filter((c) => c.path === "blobs").length, 1, "pictures are sent once");
  assert.equal(once.calls.filter((c) => c.method === "PATCH").length, 2);
  await logged(async () => {
    const always = fakeGithub((method) => (method === "PATCH" ? Response.json({}, { status: 422 }) : undefined));
    assert.equal((await send(post(form([[`spine.${A}`, webp()]])), always)).status, 502);
    assert.equal(always.calls.filter((c) => c.method === "PATCH").length, 3);
    assert.ok(always.calls.length < 50);
  });
});

test("errors of GitHub: refused token, limits, failures; the token never leaks", async () => {
  const soon = String(Math.floor(Date.now() / 1000) + 120);
  const cases: [string, Response, number, string, ((n: number) => boolean)?][] = [
    ["expired token", new Response("secret-token", { status: 401 }), 502, "storage refused"],
    ["no permission", Response.json({ message: "Resource not accessible" }, { status: 403 }), 502, "storage refused"],
    ["no access to the repository", Response.json({}, { status: 404 }), 502, "storage refused"],
    ["server error", new Response("", { status: 500 }), 502, "storage unavailable"],
    ["not JSON", new Response("<html>"), 502, "storage unavailable"],
    ["strange answer", Response.json({ object: { sha: "../x" } }), 502, "storage unavailable"],
    ["retry-after", new Response("", { status: 403, headers: { "retry-after": "30" } }), 429, "storage busy", (n) => n === 30],
    ["hourly limit", new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": soon } }), 429, "storage busy", (n) => n > 100 && n <= 120],
    ["secondary limit", Response.json({ message: "You have exceeded a secondary rate limit" }, { status: 403 }), 429, "storage busy", (n) => n === 60],
  ];
  for (const [name, answer, status, error, wait] of cases) {
    let body = "";
    const log = await logged(async () => {
      const response = await send(post(form([[`spine.${A}`, webp()]])), fakeGithub(() => answer));
      assert.equal(response.status, status, name);
      body = await response.text();
    });
    const parsed = JSON.parse(body);
    assert.equal(parsed.error, error, name);
    if (wait) assert.ok(wait(parsed.retryAfter), `${name}: ${parsed.retryAfter}`);
    assert.ok(log, name);
    assert.doesNotMatch(body + log, /secret-token/, name);
  }
  await logged(async () => {
    const offline = { calls: [], state: null, fetchImpl: (async () => { throw new Error("net"); }) as unknown as typeof fetch } as any;
    assert.equal((await send(post(form([[`spine.${A}`, webp()]])), offline)).status, 502);
    for (const over of [{ GITHUB_TOKEN: undefined }, { IMAGE_REPO: undefined }, { IMAGE_REPO: "a/../b" }]) {
      assert.equal((await send(post(form([[`spine.${A}`, webp()]])), fakeGithub(), over)).status, 500);
    }
  });
});

test("webpSize agrees with a real file", () => {
  const real = new Uint8Array(readFileSync(new URL("../../covers/rezero_35.webp", import.meta.url)));
  assert.deepEqual(webpSize(real), { width: 1000, height: 1419 });
  assert.equal(webpSize(real.subarray(0, 100)), null);
});
