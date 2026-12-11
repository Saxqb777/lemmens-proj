import { put } from "@vercel/blob";
import { requireUserId } from "@/auth";
import { readBusinessCard, type ImageInput } from "@/lib/ai";
import { listIndustries } from "@/lib/data";

export const maxDuration = 60;

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 4 * 1024 * 1024;

async function store(userId: string, file: File) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const blob = await put(`cards/${userId}/scan.${ext}`, file, { access: "public", addRandomSuffix: true, contentType: file.type });
  return blob.url;
}

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });

  const form = await req.formData();
  const files = ["front", "back"]
    .map((k) => form.get(k))
    .filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return Response.json({ error: "No photo received." }, { status: 400 });
  for (const f of files) {
    if (!TYPES.has(f.type)) return Response.json({ error: "Please use a JPG, PNG or WebP photo." }, { status: 400 });
    if (f.size > MAX_BYTES) return Response.json({ error: "That photo is too large." }, { status: 400 });
  }

  try {
    const images: ImageInput[] = await Promise.all(
      files.map(async (f) => ({ data: Buffer.from(await f.arrayBuffer()).toString("base64"), mediaType: f.type as ImageInput["mediaType"] })),
    );
    const industries = await listIndustries();
    const [fields, urls] = await Promise.all([
      readBusinessCard(images, industries.map((i) => i.label)),
      Promise.all(files.map((f) => store(userId, f))),
    ]);
    return Response.json({ fields, imageUrl: urls[0] ?? null, backImageUrl: urls[1] ?? null });
  } catch (err) {
    console.error("scan failed", err);
    const message = err instanceof Error && err.message.startsWith("The card") ? err.message : "Something went wrong reading the card. Try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}
