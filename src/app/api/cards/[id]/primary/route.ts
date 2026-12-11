import { requireUserId } from "@/auth";
import { setPrimary } from "@/lib/data";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const ok = await setPrimary(userId, id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Only your own business cards can be your main card." }, { status: 400 });
}
