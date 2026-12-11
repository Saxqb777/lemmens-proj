import { requireUserId } from "@/auth";
import { revokeShare } from "@/lib/data";

// Cancels a share link straight away.
export async function DELETE(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { code } = await ctx.params;
  await revokeShare(userId, code);
  return Response.json({ ok: true });
}
