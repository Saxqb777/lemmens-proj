import { requireUserId } from "@/auth";
import { readBusinessCard, type ImageInput } from "@/lib/ai";
import { listIndustries } from "@/lib/data";
import { formImages, UploadError } from "@/lib/upload";

export const maxDuration = 60;

// Reads the card with AI. Nothing is stored yet: photos are saved only when the person taps Save.
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });

  try {
    const form = await req.formData();
    const files = formImages(form, ["front", "back"]);
    const list = [files.front, files.back].filter(Boolean);
    if (list.length === 0) return Response.json({ error: "No photo received." }, { status: 400 });
    const images: ImageInput[] = await Promise.all(
      list.map(async (f) => ({ data: Buffer.from(await f.arrayBuffer()).toString("base64"), mediaType: f.type as ImageInput["mediaType"] })),
    );
    const industries = await listIndustries();
    const fields = await readBusinessCard(images, industries.map((i) => i.label), form.get("mine") === "1");
    return Response.json({ fields });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: err.message }, { status: 400 });
    console.error("scan failed", err);
    const message = err instanceof Error && err.message.startsWith("The card") ? err.message : "Something went wrong reading the card. Try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}
