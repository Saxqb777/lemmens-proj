import { requireUserId } from "@/auth";
import { deleteCard, updateCard, type CardInput } from "@/lib/data";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as CardInput | null;
  if (!body || !body.name?.trim()) return Response.json({ error: "A name is needed." }, { status: 400 });
  const card = await updateCard(userId, id, body);
  if (!card) return Response.json({ error: "Card not found." }, { status: 404 });
  return Response.json({ card });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  await deleteCard(userId, id);
  return Response.json({ ok: true });
}
