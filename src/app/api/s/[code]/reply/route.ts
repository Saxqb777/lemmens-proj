import { requireUserId } from "@/auth";
import { getPrimaryCard, replyToShare, type CardImages, type CardInput } from "@/lib/data";
import { tierForRole } from "@/lib/tiers";

type Body = { useOwn?: boolean; name?: string; phone?: string; email?: string; company?: string; title?: string };

// "Send your card back". Works without an account: the form fields become a card in the sender's binder.
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return Response.json({ error: "Nothing to send." }, { status: 400 });

  let input: CardInput;
  let images: CardImages = {};
  const userId = await requireUserId();
  if (body.useOwn) {
    if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
    const own = await getPrimaryCard(userId);
    if (!own) return Response.json({ error: "Make your card first." }, { status: 400 });
    input = { ...own, kind: "business", industry: own.industry };
    images = { imageUrl: own.imageUrl, backImageUrl: own.backImageUrl };
  } else {
    if (!body.name?.trim()) return Response.json({ error: "Please add your name." }, { status: 400 });
    if (!body.phone?.trim() && !body.email?.trim()) {
      return Response.json({ error: "Add a phone number or an email." }, { status: 400 });
    }
    const title = body.title ?? "";
    input = {
      name: body.name,
      phone: body.phone,
      email: body.email,
      company: body.company,
      title,
      industry: "Other",
      tier: tierForRole(title),
    };
  }

  const card = await replyToShare(code, input, images);
  if (!card) return Response.json({ error: "This link has expired." }, { status: 404 });
  return Response.json({ ok: true });
}
