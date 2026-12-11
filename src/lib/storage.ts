import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { del, put } from "@vercel/blob";

// Business card photos are stored as normal public files (unguessable links).
// Personal cards (IDs, memberships) are encrypted before upload, so the stored file is useless on its own.
// Their URLs are saved with an "enc:" prefix and only served through /api/img after a permission check.

const ENC = "enc:";

function key() {
  const raw = process.env.IMAGE_KEY ?? process.env.AUTH_SECRET;
  if (!raw) throw new Error("IMAGE_KEY is not set");
  return createHash("sha256").update(raw).digest();
}

export const isEncrypted = (url: string | null | undefined) => Boolean(url?.startsWith(ENC));

export async function storeImage(userId: string, file: Blob, opts: { private: boolean; name: string }) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!opts.private) {
    const blob = await put(`cards/${userId}/${opts.name}.jpg`, bytes, { access: "public", addRandomSuffix: true, contentType: file.type || "image/jpeg" });
    return blob.url;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
  const blob = await put(`private/${userId}/${opts.name}.bin`, body, { access: "public", addRandomSuffix: true, contentType: "application/octet-stream" });
  return ENC + blob.url;
}

// Reads a stored image back as bytes, decrypting it when needed.
export async function loadImage(url: string) {
  const real = url.startsWith(ENC) ? url.slice(ENC.length) : url;
  const res = await fetch(real, { cache: "no-store" });
  if (!res.ok) return null;
  const data = Buffer.from(await res.arrayBuffer());
  if (!url.startsWith(ENC)) return { data, type: res.headers.get("content-type") ?? "image/jpeg" };
  const iv = data.subarray(0, 12);
  const tag = data.subarray(data.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return { data: Buffer.concat([decipher.update(data.subarray(12, data.length - 16)), decipher.final()]), type: "image/jpeg" };
}

// Deletes stored photos. Failures are ignored so a missing file never blocks a delete.
export async function removeImages(urls: (string | null | undefined)[]) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  const real = urls.filter((u): u is string => Boolean(u)).map((u) => (u.startsWith(ENC) ? u.slice(ENC.length) : u));
  if (real.length) await del(real).catch(() => {});
}
