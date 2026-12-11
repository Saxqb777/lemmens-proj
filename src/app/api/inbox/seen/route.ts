import { requireUserId } from "@/auth";
import { markSeen } from "@/lib/data";

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { ids?: string[] } | null;
  await markSeen(userId, (body?.ids ?? []).slice(0, 20));
  return Response.json({ ok: true });
}
