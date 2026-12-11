import { eq } from "drizzle-orm";
import { requireUserId } from "@/auth";
import { getShare } from "@/lib/data";
import { db, schema } from "@/lib/db";
import { loadImage } from "@/lib/storage";

const FIELD = { front: "imageUrl", back: "backImageUrl", original: "originalUrl", "back-original": "backOriginalUrl" } as const;

// Serves card photos that are private or need to be same-origin (for cropping).
// Allowed for the card's owner, or for anyone holding a live share link to that card (cut-outs only).
export async function GET(req: Request, ctx: { params: Promise<{ id: string; which: string }> }) {
  const { id, which } = await ctx.params;
  if (!(which in FIELD) || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const card = await db().query.cards.findFirst({ where: eq(schema.cards.id, id) });
  if (!card) return new Response("Not found", { status: 404 });

  const userId = await requireUserId();
  let allowed = userId === card.ownerId;
  if (!allowed) {
    const code = new URL(req.url).searchParams.get("s");
    const found = code ? await getShare(code) : null;
    allowed = Boolean(found && !found.expired && found.card.id === id && (which === "front" || which === "back"));
  }
  if (!allowed) return new Response("Not allowed", { status: 403 });

  const url = card[FIELD[which as keyof typeof FIELD]];
  if (!url) return new Response("Not found", { status: 404 });
  const img = await loadImage(url);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex" },
  });
}
