import { requireUserId } from "@/auth";
import { createCard, listIndustries, type CardInput } from "@/lib/data";

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as CardInput | null;
  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return Response.json({ error: "A name is needed." }, { status: 400 });
  }
  const card = await createCard(userId, body, "scan");
  const industries = await listIndustries();
  return Response.json({ card, industry: industries.find((i) => i.slug === card.industry) ?? null });
}
