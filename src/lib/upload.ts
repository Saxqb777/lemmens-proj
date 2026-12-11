import "server-only";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024;

// Pulls the named image files out of a form, checking type and size.
export function formImages(form: FormData, names: string[]) {
  const out: Record<string, File> = {};
  for (const n of names) {
    const f = form.get(n);
    if (!(f instanceof File) || f.size === 0) continue;
    if (!TYPES.has(f.type)) throw new UploadError("Please use a JPG, PNG or WebP photo.");
    if (f.size > MAX_BYTES) throw new UploadError("That photo is too large.");
    out[n] = f;
  }
  return out;
}

export class UploadError extends Error {}
