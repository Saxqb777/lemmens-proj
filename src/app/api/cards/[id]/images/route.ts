import { requireUserId } from "@/auth";
import { clientImages, getCard, setCardImages } from "@/lib/data";
import { storeImage } from "@/lib/storage";
import { formImages, UploadError } from "@/lib/upload";

// Replaces the cut-out photos after a re-crop. The originals are kept.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const card = await getCard(userId, id);
  if (!card) return Response.json({ error: "Card not found." }, { status: 404 });
  try {
    const files = formImages(await req.formData(), ["front", "back"]);
    const [imageUrl, backImageUrl] = await Promise.all([
      files.front ? storeImage(userId, files.front, { private: card.isPrivate, name: "front" }) : undefined,
      files.back ? storeImage(userId, files.back, { private: card.isPrivate, name: "back" }) : undefined,
    ]);
    const row = await setCardImages(userId, id, { imageUrl, backImageUrl });
    return Response.json({ card: row ? { ...row, ...clientImages(row) } : null });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: err.message }, { status: 400 });
    console.error("re-crop failed", err);
    return Response.json({ error: "Could not save the new crop." }, { status: 500 });
  }
}
