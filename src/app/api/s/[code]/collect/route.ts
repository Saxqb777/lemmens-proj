import { requireUserId } from "@/auth";
import { collectShare } from "@/lib/data";

export async function POST(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { code } = await ctx.params;
  const result = await collectShare(userId, code);
  if (!result) return Response.json({ error: "This link has expired." }, { status: 404 });
  return Response.json({ cardId: result.card.id, own: result.own });
}
