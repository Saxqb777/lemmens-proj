import { requireUserId } from "@/auth";
import { saveOwnCard, type CardInput } from "@/lib/data";

// "Make a card": creates or edits one of your own business cards.
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as (CardInput & { id?: string }) | null;
  if (!body?.name?.trim()) return Response.json({ error: "Please add your name." }, { status: 400 });
  if (!body.phone?.trim() && !body.email?.trim()) return Response.json({ error: "Add a phone number or an email." }, { status: 400 });
  const card = await saveOwnCard(userId, body, body.id);
  if (!card) return Response.json({ error: "Card not found." }, { status: 404 });
  return Response.json({ card });
}
