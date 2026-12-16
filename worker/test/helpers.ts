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
    return Response.json({ nextPage: "", bibs: data[number] ?? [] });
  }) as unknown as typeof fetch;
}
