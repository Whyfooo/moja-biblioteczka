import { matchesSignature } from "./image.ts";

/** Limit of the whole request body. Also the hard limit of one batch. */
export const MAX_BATCH_BYTES = 2 * 1024 * 1024;
export const MAX_FILES = 20;

/** What is stored for each kind: folder in the image repository and limits of one file. */
const KINDS = {
  spine: { folder: "spines", maxBytes: 150 * 1024, maxWidth: 1000, maxHeight: 800 },
  cover: { folder: "covers", maxBytes: 500 * 1024, maxWidth: 640, maxHeight: 960 },
} as const;

/** A checked file. `name` is the name of the form field, `path` the place in the image repository. */
export interface ImageFile {
  name: string;
  path: string;
  bytes: Uint8Array;
}

export type Batch = { files: ImageFile[] } | { error: string; file?: string };

// Only what a canvas writes. EXIF and XMP may hold a location and the repository is public; unknown chunks are refused too.
const ALLOWED_CHUNKS = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP"]);

/** Size of a still WebP picture, or null when the file is damaged, animated, carries metadata or has anything after its end. */
export function webpSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (!matchesSignature(bytes, "image/webp")) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(4, true) + 8 !== bytes.byteLength) return null;
  let size: { width: number; height: number } | null = null;
  for (let offset = 12; offset < bytes.byteLength; ) {
    if (offset + 8 > bytes.byteLength) return null;
    const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const length = view.getUint32(offset + 4, true);
    const data = offset + 8;
    if (!ALLOWED_CHUNKS.has(type) || data + length > bytes.byteLength) return null;
    if (type === "VP8 ") {
      if (length < 10 || bytes[data + 3] !== 0x9d || bytes[data + 4] !== 0x01 || bytes[data + 5] !== 0x2a) return null;
      size = { width: view.getUint16(data + 6, true) & 0x3fff, height: view.getUint16(data + 8, true) & 0x3fff };
    } else if (type === "VP8L") {
      if (length < 5 || bytes[data] !== 0x2f) return null;
      const bits = view.getUint32(data + 1, true);
      size = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    offset = data + length + (length % 2);
  }
  return size && size.width > 0 && size.height > 0 ? size : null;
}

async function shortHash(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
  return [...digest.subarray(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Multipart body -> checked files. A field is named `spine.<volume ID>` or `cover.<volume ID>`; the client never sends a path.
 * The name of the stored file contains a hash of its content, so a changed picture is always a new file and nothing is overwritten.
 * One bad file refuses the whole batch.
 */
export async function readBatch(bytes: Uint8Array, contentType: string | null): Promise<Batch> {
  let form: FormData;
  try {
    form = await new Response(bytes as Uint8Array<ArrayBuffer>, { headers: { "Content-Type": contentType ?? "" } }).formData();
  } catch {
    return { error: "expected multipart/form-data" };
  }
  const entries = [...form.entries()] as [string, unknown][];
  if (!entries.length || entries.length > MAX_FILES) return { error: `expected 1-${MAX_FILES} files` };

  const files: ImageFile[] = [];
  for (const [name, value] of entries) {
    const match = /^(spine|cover)\.([A-Za-z0-9]{20})$/.exec(name);
    if (!match) return { error: "bad file name" };
    if (files.some((f) => f.name === name)) return { error: "repeated file", file: name };
    if (!(value instanceof Blob)) return { error: "not a file", file: name };
    const kind = KINDS[match[1] as keyof typeof KINDS];
    if (value.size > kind.maxBytes) return { error: "file too large", file: name };
    const content = new Uint8Array(await value.arrayBuffer());
    const size = value.type === "image/webp" ? webpSize(content) : null;
    if (!size) return { error: "not a plain WebP picture", file: name };
    if (size.width > kind.maxWidth || size.height > kind.maxHeight) return { error: "picture too large", file: name };
    files.push({ name, path: `${kind.folder}/${match[2]}-${await shortHash(content)}.webp`, bytes: content });
  }
  return { files };
}

/** Address of the image repository on GitHub Pages, with a slash at the end. */
export function pagesUrl(repo: string): string {
  const [owner, name] = repo.split("/");
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}
