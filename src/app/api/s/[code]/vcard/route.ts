import { getShare } from "@/lib/data";
import { vcardResponse } from "@/lib/vcard";

// Public: anyone with the link can save the contact, no app or login needed.
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const found = await getShare(code);
  if (!found || found.expired || found.card.kind !== "business") return new Response("This link has expired.", { status: 404 });
  return vcardResponse(found.card);
}
