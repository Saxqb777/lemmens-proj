import { requireUserId } from "@/auth";
import { clientImages, createCard, listIndustries, type CardInput } from "@/lib/data";
import { isKind, isPersonal } from "@/lib/kinds";
import { storeImage } from "@/lib/storage";
import { formImages, UploadError } from "@/lib/upload";

export const maxDuration = 30;

// Saves a scanned card: the details as JSON in "data", plus the cut-out and original photos.
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  try {
    const form = await req.formData();
    const body = JSON.parse(String(form.get("data") ?? "null")) as (CardInput & { mine?: boolean }) | null;
    if (!body || typeof body.name !== "string" || !body.name.trim()) return Response.json({ error: "A name is needed." }, { status: 400 });
    const mine = Boolean(body.mine);
    const priv = mine && isKind(body.kind) && isPersonal(body.kind);
    const files = formImages(form, ["front", "back", "frontOriginal", "backOriginal"]);
    const put = (name: string) => (files[name] ? storeImage(userId, files[name], { private: priv, name }) : Promise.resolve(null));
    const [imageUrl, backImageUrl, originalUrl, backOriginalUrl] = await Promise.all([put("front"), put("back"), put("frontOriginal"), put("backOriginal")]);
    const card = await createCard(userId, body, mine ? "scan-own" : "scan", {
      isOwn: mine,
      images: { imageUrl, backImageUrl, originalUrl, backOriginalUrl },
    });
    const industries = await listIndustries();
    return Response.json({
      card: { ...card, ...clientImages(card) },
      industry: industries.find((i) => i.slug === card.industry) ?? null,
    });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: err.message }, { status: 400 });
    console.error("save failed", err);
    return Response.json({ error: "Could not save the card. Try again." }, { status: 500 });
  }
}
