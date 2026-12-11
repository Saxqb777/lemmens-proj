import { requireUserId } from "@/auth";
import { createShare } from "@/lib/data";

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { cardId?: string; askBack?: boolean } | null;
  if (!body?.cardId) return Response.json({ error: "Which card?" }, { status: 400 });
  const code = await createShare(userId, body.cardId, Boolean(body.askBack));
  if (!code) return Response.json({ error: "Card not found." }, { status: 404 });
  const origin = new URL(req.url).origin;
  return Response.json({ code, url: `${origin}/c/${code}` });
}
