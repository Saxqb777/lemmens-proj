import { auth } from "@/auth";
import { checkPin, pinStatus, setPin, validPin } from "@/lib/pin";

const FRESH_SIGN_IN_MS = 10 * 60_000;

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Please sign in first." }, { status: 401 });
  return Response.json(await pinStatus(session.user.id));
}

// Creates or changes the sharing PIN. Changing needs the current PIN, or a Google sign-in in the last 10 minutes.
export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { pin?: string; currentPin?: string } | null;
  if (!validPin(body?.pin)) return Response.json({ error: "Use 4 to 6 digits." }, { status: 400 });

  const { hasPin } = await pinStatus(userId);
  if (hasPin) {
    const fresh = typeof session.signedInAt === "number" && Date.now() - session.signedInAt < FRESH_SIGN_IN_MS;
    if (!fresh) {
      const check = await checkPin(userId, body.currentPin);
      if (!check.ok) return Response.json({ error: check.error }, { status: 403 });
    }
  }
  await setPin(userId, body.pin);
  return Response.json({ ok: true });
}
