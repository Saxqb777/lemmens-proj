import { requireUserId } from "@/auth";
import { createShare, getCard } from "@/lib/data";
import { isPersonal } from "@/lib/kinds";
import { checkPin } from "@/lib/pin";

const EXPIRY_HOURS: Record<string, number> = { "1h": 1, "24h": 24, "7d": 168 };

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { cardId?: string; askBack?: boolean; pin?: string; expiresIn?: string } | null;
  if (!body?.cardId) return Response.json({ error: "Which card?" }, { status: 400 });
  const card = await getCard(userId, body.cardId);
  if (!card) return Response.json({ error: "Card not found." }, { status: 404 });

  // Personal cards (IDs, memberships) need the PIN, and their links always expire.
  let expiresAt: Date | null = null;
  if (isPersonal(card.kind)) {
    const check = await checkPin(userId, body.pin);
    if (!check.ok) return Response.json({ error: check.error, noPin: check.noPin ?? false }, { status: 403 });
    const hours = EXPIRY_HOURS[body.expiresIn ?? "24h"] ?? 24;
    expiresAt = new Date(Date.now() + hours * 3600_000);
  }

  const code = await createShare(userId, card.id, { askBack: Boolean(body.askBack), expiresAt });
  if (!code) return Response.json({ error: "Card not found." }, { status: 404 });
  const origin = new URL(req.url).origin;
  return Response.json({ code, url: `${origin}/c/${code}`, expiresAt });
}
