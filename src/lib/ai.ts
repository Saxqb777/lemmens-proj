import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const CardFields = z.object({
  is_business_card: z.boolean().describe("False if the photo does not show a business card"),
  name: z.string().describe("Person's full name, or empty string"),
  title: z.string().describe("Job title exactly as printed, or empty string"),
  company: z.string().describe("Company or organisation name, or empty string"),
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

export async function readBusinessCard(images: ImageInput[], industryLabels: string[]): Promise<CardFields> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  content.push({
    type: "text",
    text: `Read this business card${images.length > 1 ? " (front, then back)" : ""} and fill in the fields.
Copy text exactly as printed. Leave a field as an empty string when it is not on the card; never guess contact details.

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
