import { requireUserId } from "@/auth";
import { findCardCorners } from "@/lib/ai";
import { getCard } from "@/lib/data";
import { loadImage } from "@/lib/storage";

export const maxDuration = 60;

// Finds where the card sits in its original photo, for re-cropping older cards.
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const card = await getCard(userId, id);
  if (!card?.originalUrl) return Response.json({ error: "No original photo for this card." }, { status: 404 });
  try {
    const find = async (url: string | null) => {
      if (!url) return [];
      const img = await loadImage(url);
      if (!img) return [];
      const type = ["image/png", "image/webp"].includes(img.type) ? (img.type as "image/png" | "image/webp") : "image/jpeg";
      return findCardCorners({ data: img.data.toString("base64"), mediaType: type });
    };
    const [front, back] = await Promise.all([find(card.originalUrl), find(card.backOriginalUrl)]);
    return Response.json({ front, back });
  } catch (err) {
    console.error("corners failed", err);
    return Response.json({ error: "Could not find the card edges." }, { status: 500 });
  }
}
