import { readFileSync } from "node:fs";

/** Trimmed real BN answers (CC0), keyed by the number in the query. */
export const bnFixtures: Record<string, unknown[]> = JSON.parse(
  readFileSync(new URL("./fixtures/bn.json", import.meta.url), "utf8"),
);

/** A fake BN that answers from the fixtures; `calls` collects the requested numbers. */
export function fakeBn(calls: string[] = [], data = bnFixtures): typeof fetch {
  return (async (input: string) => {
    const url = new URL(input);
    if (url.origin !== "https://data.bn.org.pl") throw new Error("unexpected host");
    const number = url.searchParams.get("isbnIssn") ?? "";
    calls.push(number);
    const since = Number(url.searchParams.get("sinceId") ?? 0);
    const bibs = (data[number] ?? []).filter((b) => Number((b as { id: number }).id) >= since);
    return Response.json({ nextPage: "https://evil.example/", bibs: bibs.slice(0, Number(url.searchParams.get("limit"))) });
  }) as unknown as typeof fetch;
}
