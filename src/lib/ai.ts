import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const Point = z.object({
  x: z.number().describe("Horizontal position, 0 = left edge of the photo, 1000 = right edge"),
  y: z.number().describe("Vertical position, 0 = top edge of the photo, 1000 = bottom edge"),
});
const Corners = z
  .array(Point)
  .describe("The 4 outer corners of the physical card in this photo, in order: top-left, top-right, bottom-right, bottom-left (as the card reads upright). Empty array if no card is visible.");

const CardFields = z.object({
  is_business_card: z.boolean().describe("False if the photo does not show a business card"),
  kind: z
    .enum(["business", "id", "membership", "other"])
    .describe("business = business or visiting card; id = government ID, driving licence, passport, residence or work ID badge; membership = gym, club, loyalty, airline, library or insurance card; other = anything else"),
  doc_label: z.string().describe("For non-business cards, what it is in 1 to 3 words, e.g. 'Driving licence', 'Emirates ID', 'Gym membership'. Empty for business cards"),
  doc_number: z.string().describe("ID, licence or member number exactly as printed, or empty string"),
  expires_on: z.string().describe("Expiry date as YYYY-MM-DD if printed, or empty string"),
  front_corners: Corners,
  back_corners: Corners.describe("Corners of the card in the second photo, same rules. Empty array if there is no second photo."),
  name: z.string().describe("Person's full name, or empty string"),
  title: z.string().describe("Job title exactly as printed, or empty string"),
  company: z.string().describe("Company or organisation name (for IDs and memberships: the issuer), or empty string"),
  phone: z.string().describe("Main phone number with country code if printed, or empty string"),
  email: z.string().describe("Email address, or empty string"),
  website: z.string().describe("Website, or empty string"),
  address: z.string().describe("Postal address on one line, or empty string"),
  industry: z
    .string()
    .describe("Label of the best matching industry from the list given, or a new short Title Case label of 1 to 3 words"),
  tier: z.enum(["standard", "matte", "embossed", "foil"]).describe("Paper tier from the job title, using the rules given"),
});
export type CardFields = z.infer<typeof CardFields>;

export type ImageInput = { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };

const RULES = `Paper tier rules, from the job title:
- foil: CEO, CFO, CTO, COO and other C-level, chief, founder, co-founder, owner, president, chair, managing director
- embossed: director, head of, VP, vice president, partner, principal, general manager
- matte: manager, team lead, senior, supervisor
- standard: everyone else (staff, associate, specialist, assistant, coordinator, engineer, analyst)
If there is no title, use matte. Founders and owners are always foil, whatever the company size.`;

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}

export async function readBusinessCard(images: ImageInput[], industryLabels: string[], mine = false): Promise<CardFields> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  content.push({
    type: "text",
    text: `Read this card${images.length > 1 ? " (photo 1 is the front, photo 2 the back)" : ""} and fill in the fields.
${mine ? "It belongs to the person scanning it: it may be their business card, an ID, a membership card or something else. Decide which." : "It is probably someone else's business card."}
Copy text exactly as printed. Leave a field as an empty string when it is not on the card; never guess contact details.
Also mark the 4 corners of the card itself in each photo, so it can be cut out of the background. Be precise: use the card's outer edge, not the text.

Industries that already exist: ${industryLabels.join(", ")}.
Pick one of those when it fits. Otherwise give a new short label (for example "Aviation" or "Education").

${RULES}`,
  });

  const response = await anthropic().beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: betaZodOutputFormat(CardFields) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") throw new Error("The card could not be read. Try another photo.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("The card could not be read. Try another photo.");
  return parsed;
}

const CornersOnly = z.object({ corners: Corners });

// Used to re-crop a card saved before cut-outs existed.
export async function findCardCorners(image: ImageInput) {
  const response = await anthropic().beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    output_config: { effort: "low", format: betaZodOutputFormat(CornersOnly) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
          { type: "text", text: "Mark the 4 outer corners of the card in this photo so it can be cut out of the background. Use the card's outer edge." },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return [];
  return response.parsed_output.corners;
}
