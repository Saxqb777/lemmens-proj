import { requireUserId } from "@/auth";
import { listIndustries, unseenInbox } from "@/lib/data";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return Response.json({ items: [] });
  const [items, industries] = await Promise.all([unseenInbox(userId), listIndustries()]);
  return Response.json({ items, industries }, { headers: { "Cache-Control": "no-store" } });
}
