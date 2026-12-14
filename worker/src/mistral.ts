import type { ImageType } from "./image.ts";
import { parseScanResult, type ScanResult } from "./result.ts";

const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const TIMEOUT_MS = 30_000;

const PROMPT = `You read photos of manga and light novel books (front cover, spine or back cover).
Editions are usually Polish or English. Read only what is actually visible; never guess.
Return a JSON object with:
- "title": the series title as printed (without the volume number), or null.
- "volume": the volume number as a number, or null. Half volumes such as "10.5" must be returned as 10.5.
- "publisher": the publisher name as printed (logo text counts), or null.
- "isbn": the ISBN digits if an ISBN or barcode number is legible, or null.
- "confidence": your overall confidence from 0 to 1 that the fields you filled are correct.
Use null for anything that is not clearly readable.`;

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: ["string", "null"] },
    volume: { type: ["number", "null"] },
    publisher: { type: ["string", "null"] },
    isbn: { type: ["string", "null"] },
    confidence: { type: ["number", "null"] },
  },
  required: ["title", "volume", "publisher", "isbn", "confidence"],
  additionalProperties: false,
};

export class UpstreamError extends Error {}

export async function scanCover(
  apiKey: string,
  model: string,
  type: ImageType,
  base64: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ScanResult> {
  let response: Response;
  try {
    response = await fetchImpl(MISTRAL_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 300,
        response_format: {
          type: "json_schema",
          json_schema: { name: "cover_scan", schema: SCHEMA, strict: true },
        },
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: PROMPT },
              { type: "image_url", image_url: `data:${type};base64,${base64}` },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new UpstreamError("mistral: network error or timeout");
  }
  if (!response.ok) {
    // Status only: the response body could echo request data.
    throw new UpstreamError(`mistral: HTTP ${response.status}`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new UpstreamError("mistral: invalid JSON envelope");
  }
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message
    ?.content;
  const result = parseScanResult(content);
  if (!result) throw new UpstreamError("mistral: answer is not a JSON object");
  return result;
}
