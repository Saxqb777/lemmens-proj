import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { db, schema } from "@/lib/db";
import { colorFor, SEED_INDUSTRIES, shortFor, slugify } from "@/lib/industries";
import { isTier, type Tier } from "@/lib/tiers";

const { cards, industries, shares, inbox, users } = schema;
const shareCode = customAlphabet("23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", 10);

export type CardInput = {
  name: string;
  title?: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  industry: string;
  tier?: string;
  imageUrl?: string | null;
  backImageUrl?: string | null;
  metAt?: string;
  metOn?: string;
  note?: string;
};

const clip = (v: string | undefined | null, n = 200) => (v ?? "").toString().trim().slice(0, n);

export async function listIndustries() {
  const rows = await db().select().from(industries).orderBy(asc(industries.createdAt), asc(industries.label));
  if (rows.length === 0) {
    await db().insert(industries).values(SEED_INDUSTRIES).onConflictDoNothing();
    return db().select().from(industries).orderBy(asc(industries.createdAt), asc(industries.label));
  }
  return rows;
}

// Finds the industry by slug or label, or creates it.
export async function ensureIndustry(labelOrSlug: string) {
  const all = await listIndustries();
  const wanted = labelOrSlug.trim();
  const slug = slugify(wanted);
  const hit = all.find((i) => i.slug === slug || i.label.toLowerCase() === wanted.toLowerCase());
  if (hit) return hit;
  const label = wanted.slice(0, 40) || "Other";
  const row = { slug, label, short: shortFor(label), color: colorFor(slug) };
  await db().insert(industries).values(row).onConflictDoNothing();
  return (await db().query.industries.findFirst({ where: eq(industries.slug, slug) }))!;
}

async function nextNum(ownerId: string) {
  const r = await db()
    .select({ n: sql<number>`coalesce(max(${cards.num}), 0) + 1` })
    .from(cards)
    .where(eq(cards.ownerId, ownerId));
  return Number(r[0]?.n ?? 1);
}

function cleanInput(input: CardInput) {
  const tier: Tier = input.tier && isTier(input.tier) ? input.tier : "standard";
  return {
    name: clip(input.name, 120) || "Unnamed",
    title: clip(input.title, 120),
    company: clip(input.company, 120),
    phone: clip(input.phone, 60),
    email: clip(input.email, 120),
    website: clip(input.website, 200),
    address: clip(input.address, 300),
    tier,
    imageUrl: input.imageUrl ?? null,
    backImageUrl: input.backImageUrl ?? null,
    metAt: clip(input.metAt, 160),
    metOn: clip(input.metOn, 40),
    note: clip(input.note, 2000),
  };
}

export async function createCard(ownerId: string, input: CardInput, source: string, isOwn = false) {
  const ind = await ensureIndustry(input.industry || "Other");
  const num = await nextNum(ownerId);
  const [row] = await db()
    .insert(cards)
    .values({ ...cleanInput(input), industry: ind.slug, ownerId, num, source, isOwn })
    .returning();
  return row;
}

export async function updateCard(ownerId: string, id: string, input: CardInput) {
  const ind = await ensureIndustry(input.industry || "Other");
  const [row] = await db()
    .update(cards)
    .set({ ...cleanInput(input), industry: ind.slug })
    .where(and(eq(cards.id, id), eq(cards.ownerId, ownerId)))
    .returning();
  return row ?? null;
}

export async function deleteCard(ownerId: string, id: string) {
  await db().delete(cards).where(and(eq(cards.id, id), eq(cards.ownerId, ownerId)));
}

export async function listCards(ownerId: string) {
  return db()
    .select()
    .from(cards)
    .where(and(eq(cards.ownerId, ownerId), eq(cards.isOwn, false)))
    .orderBy(desc(cards.createdAt));
}

export async function getCard(ownerId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await db().query.cards.findFirst({ where: and(eq(cards.id, id), eq(cards.ownerId, ownerId)) })) ?? null;
}

export async function getOwnCard(ownerId: string) {
  return (await db().query.cards.findFirst({ where: and(eq(cards.ownerId, ownerId), eq(cards.isOwn, true)) })) ?? null;
}

export async function saveOwnCard(ownerId: string, input: CardInput) {
  const existing = await getOwnCard(ownerId);
  if (existing) return updateCard(ownerId, existing.id, input);
  return createCard(ownerId, input, "manual", true);
}

export async function createShare(senderId: string, cardId: string, askBack: boolean) {
  const card = await getCard(senderId, cardId);
  if (!card) return null;
  const code = shareCode();
  await db().insert(shares).values({ code, cardId, senderId, askBack });
  return code;
}

export async function getShare(code: string) {
  if (!/^[0-9A-Za-z]{6,20}$/.test(code)) return null;
  const share = await db().query.shares.findFirst({ where: eq(shares.code, code) });
  if (!share) return null;
  const card = await db().query.cards.findFirst({ where: eq(cards.id, share.cardId) });
  const sender = await db().query.users.findFirst({ where: eq(users.id, share.senderId) });
  if (!card || !sender) return null;
  return { share, card, senderName: sender.name ?? "Someone" };
}

const copyFields = (c: schema.Card): CardInput => ({
  name: c.name,
  title: c.title,
  company: c.company,
  phone: c.phone,
  email: c.email,
  website: c.website,
  address: c.address,
  industry: c.industry,
  tier: c.tier,
  imageUrl: c.imageUrl,
  backImageUrl: c.backImageUrl,
});

// Someone signed in taps "Add to my CardDex" on a shared link.
export async function collectShare(userId: string, code: string) {
  const found = await getShare(code);
  if (!found) return null;
  if (found.share.senderId === userId) return { card: found.card, own: true };
  const today = new Date().toISOString().slice(0, 10);
  const card = await createCard(userId, { ...copyFields(found.card), metOn: today }, "shared");
  const me = await db().query.users.findFirst({ where: eq(users.id, userId) });
  await db().insert(inbox).values([
    { userId, cardId: card.id, kind: "received", fromName: found.card.name },
    { userId: found.share.senderId, cardId: found.card.id, kind: "opened", fromName: me?.name ?? "Someone" },
  ]);
  return { card, own: false };
}

// "Send your card back", from a signed-in user's own card or a short form.
export async function replyToShare(code: string, input: CardInput, fromUserId?: string | null) {
  const found = await getShare(code);
  if (!found) return null;
  const today = new Date().toISOString().slice(0, 10);
  const card = await createCard(found.share.senderId, { ...input, metOn: today }, "received");
  await db().insert(inbox).values({ userId: found.share.senderId, cardId: card.id, kind: "received", fromName: card.name });
  void fromUserId;
  return card;
}

export async function unseenInbox(userId: string) {
  const rows = await db()
    .select()
    .from(inbox)
    .where(and(eq(inbox.userId, userId), eq(inbox.seen, false)))
    .orderBy(asc(inbox.createdAt))
    .limit(10);
  const withCards = await Promise.all(
    rows.map(async (r) => ({
      ...r,
      card: r.cardId ? ((await db().query.cards.findFirst({ where: eq(cards.id, r.cardId) })) ?? null) : null,
    })),
  );
  return withCards;
}

export async function markSeen(userId: string, ids: string[]) {
  for (const id of ids) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
    await db().update(inbox).set({ seen: true }).where(and(eq(inbox.id, id), eq(inbox.userId, userId)));
  }
}
