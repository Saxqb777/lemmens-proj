import { requireUserId } from "@/auth";
import { getCard } from "@/lib/data";
import { vcardResponse } from "@/lib/vcard";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return new Response("Please sign in first.", { status: 401 });
  const { id } = await ctx.params;
  const card = await getCard(userId, id);
  if (!card) return new Response("Card not found.", { status: 404 });
  return vcardResponse(card);
}
