import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { db, schema } from "@/lib/db";
import { colorFor, SEED_INDUSTRIES, shortFor, slugify } from "@/lib/industries";
import { isKind, isPersonal, type Kind } from "@/lib/kinds";
import { isEncrypted, removeImages } from "@/lib/storage";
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
  kind?: string;
  docLabel?: string;
  docNumber?: string;
  expiresOn?: string;
  metAt?: string;
  metOn?: string;
  note?: string;
};

export type CardImages = {
  imageUrl?: string | null;
  backImageUrl?: string | null;
  originalUrl?: string | null;
  backOriginalUrl?: string | null;
};

const clip = (v: string | undefined | null, n = 200) => (v ?? "").toString().trim().slice(0, n);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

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

// Text fields only. Photos are changed through setCardImages, so an edit can never wipe them.
function cleanInput(input: CardInput) {
  const tier: Tier = input.tier && isTier(input.tier) ? input.tier : "standard";
  const expiresOn = clip(input.expiresOn, 10);
  const metOn = clip(input.metOn, 10);
  return {
    name: clip(input.name, 120) || "Unnamed",
    title: clip(input.title, 120),
    company: clip(input.company, 120),
    phone: clip(input.phone, 60),
    email: clip(input.email, 120),
    website: clip(input.website, 200),
    address: clip(input.address, 300),
    tier,
    docLabel: clip(input.docLabel, 60),
    docNumber: clip(input.docNumber, 60),
    expiresOn: isDate(expiresOn) ? expiresOn : "",
    metAt: clip(input.metAt, 160),
    metOn: isDate(metOn) ? metOn : "",
    note: clip(input.note, 2000),
  };
}

export async function createCard(
  ownerId: string,
  input: CardInput,
  source: string,
  opts: { isOwn?: boolean; images?: CardImages } = {},
) {
  const isOwn = Boolean(opts.isOwn);
  // Only your own cards can be personal. Anything collected from someone else is a business card.
  const kind: Kind = isOwn && isKind(input.kind) ? input.kind : "business";
  const ind = await ensureIndustry(input.industry || "Other");
  const num = await nextNum(ownerId);
  const firstBusiness = isOwn && kind === "business" && !(await getPrimaryCard(ownerId));
  const [row] = await db()
    .insert(cards)
    .values({
      ...cleanInput(input),
      industry: ind.slug,
      ownerId,
      num,
      source,
      isOwn,
      kind,
      isPrivate: isPersonal(kind),
      isPrimary: firstBusiness,
      imageUrl: opts.images?.imageUrl ?? null,
      backImageUrl: opts.images?.backImageUrl ?? null,
      originalUrl: opts.images?.originalUrl ?? null,
      backOriginalUrl: opts.images?.backOriginalUrl ?? null,
    })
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

export async function setCardImages(ownerId: string, id: string, images: CardImages) {
  const set: CardImages = {};
  if (images.imageUrl !== undefined) set.imageUrl = images.imageUrl;
  if (images.backImageUrl !== undefined) set.backImageUrl = images.backImageUrl;
  if (Object.keys(set).length === 0) return getCard(ownerId, id);
  const before = await getCard(ownerId, id);
  const [row] = await db().update(cards).set(set).where(and(eq(cards.id, id), eq(cards.ownerId, ownerId))).returning();
  if (row && before) await removeUnused([before.imageUrl, before.backImageUrl].filter((u) => u !== row.imageUrl && u !== row.backImageUrl));
  return row ?? null;
}

// Photos can be shared by copies of a card (someone saved yours), so only delete ones no card still uses.
async function removeUnused(urls: (string | null)[]) {
  const list = [...new Set(urls.filter((u): u is string => Boolean(u)))];
  if (!list.length) return;
  const stillUsed = new Set<string>();
  for (const u of list) {
    const ref = await db()
      .select({ id: cards.id })
      .from(cards)
      .where(sql`${cards.imageUrl} = ${u} or ${cards.backImageUrl} = ${u} or ${cards.originalUrl} = ${u} or ${cards.backOriginalUrl} = ${u}`)
      .limit(1);
    if (ref.length) stillUsed.add(u);
  }
  await removeImages(list.filter((u) => !stillUsed.has(u)));
}

export async function deleteCard(ownerId: string, id: string) {
  const [row] = await db().delete(cards).where(and(eq(cards.id, id), eq(cards.ownerId, ownerId))).returning();
  if (row) await removeUnused([row.imageUrl, row.backImageUrl, row.originalUrl, row.backOriginalUrl]);
}

export async function listCards(ownerId: string) {
  return db()
    .select()
    .from(cards)
    .where(and(eq(cards.ownerId, ownerId), eq(cards.isOwn, false)))
    .orderBy(desc(cards.createdAt));
}

export async function listOwnCards(ownerId: string) {
  return db()
    .select()
    .from(cards)
    .where(and(eq(cards.ownerId, ownerId), eq(cards.isOwn, true)))
    .orderBy(desc(cards.isPrimary), asc(cards.createdAt));
}

export async function getCard(ownerId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await db().query.cards.findFirst({ where: and(eq(cards.id, id), eq(cards.ownerId, ownerId)) })) ?? null;
}

// Your main business card: the one sent back in a swap and shown first on the share screen.
export async function getPrimaryCard(ownerId: string) {
  const own = await db()
    .select()
    .from(cards)
    .where(and(eq(cards.ownerId, ownerId), eq(cards.isOwn, true), eq(cards.kind, "business")))
    .orderBy(desc(cards.isPrimary), asc(cards.createdAt))
    .limit(1);
  return own[0] ?? null;
}

export async function setPrimary(ownerId: string, id: string) {
  const card = await getCard(ownerId, id);
  if (!card || !card.isOwn || card.kind !== "business") return false;
  await db().update(cards).set({ isPrimary: false }).where(and(eq(cards.ownerId, ownerId), eq(cards.isOwn, true)));
  await db().update(cards).set({ isPrimary: true }).where(eq(cards.id, id));
  return true;
}

// "Make a card" form: creates a new business card of your own, or edits one.
export async function saveOwnCard(ownerId: string, input: CardInput, id?: string) {
  if (id) {
    const existing = await getCard(ownerId, id);
    if (!existing?.isOwn) return null;
    return updateCard(ownerId, id, input);
  }
  return createCard(ownerId, { ...input, kind: "business" }, "manual", { isOwn: true });
}

// Photos of personal cards are encrypted; these links go through /api/img, which checks access.
export function clientImages(card: schema.Card, shareCode?: string) {
  const q = shareCode ? `?s=${encodeURIComponent(shareCode)}` : "";
  const map = (url: string | null, which: string) => (url ? (isEncrypted(url) ? `/api/img/${card.id}/${which}${q}` : url) : null);
  return {
    imageUrl: map(card.imageUrl, "front"),
    backImageUrl: map(card.backImageUrl, "back"),
    originalUrl: card.originalUrl ? `/api/img/${card.id}/original${q}` : null,
    backOriginalUrl: card.backOriginalUrl ? `/api/img/${card.id}/back-original${q}` : null,
  };
}

export async function createShare(senderId: string, cardId: string, opts: { askBack: boolean; expiresAt?: Date | null }) {
  const card = await getCard(senderId, cardId);
  if (!card) return null;
  const code = shareCode();
  await db()
    .insert(shares)
    .values({ code, cardId, senderId, askBack: card.kind === "business" ? opts.askBack : false, expiresAt: opts.expiresAt ?? null });
  return code;
}

const live = (s: schema.Share) => !s.revokedAt && (!s.expiresAt || s.expiresAt.getTime() > Date.now());

export async function getShare(code: string) {
  if (!/^[0-9A-Za-z]{6,20}$/.test(code)) return null;
  const share = await db().query.shares.findFirst({ where: eq(shares.code, code) });
  if (!share) return null;
  if (!live(share)) return { expired: true as const };
  const card = await db().query.cards.findFirst({ where: eq(cards.id, share.cardId) });
  const sender = await db().query.users.findFirst({ where: eq(users.id, share.senderId) });
  if (!card || !sender) return null;
  return { expired: false as const, share, card, senderName: sender.name ?? "Someone" };
}

export async function activeShares(senderId: string, cardId: string) {
  const rows = await db()
    .select()
    .from(shares)
    .where(and(eq(shares.senderId, senderId), eq(shares.cardId, cardId)))
    .orderBy(desc(shares.createdAt));
  return rows.filter(live);
}

export async function revokeShare(senderId: string, code: string) {
  await db().update(shares).set({ revokedAt: new Date() }).where(and(eq(shares.code, code), eq(shares.senderId, senderId)));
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
});

// Someone signed in taps "Add to my CardDex" on a shared link. Business cards only.
export async function collectShare(userId: string, code: string) {
  const found = await getShare(code);
  if (!found || found.expired || found.card.kind !== "business") return null;
  if (found.share.senderId === userId) return { card: found.card, own: true };
  const today = new Date().toISOString().slice(0, 10);
  const card = await createCard(userId, { ...copyFields(found.card), metOn: today }, "shared", {
    images: { imageUrl: found.card.imageUrl, backImageUrl: found.card.backImageUrl },
  });
  const me = await db().query.users.findFirst({ where: eq(users.id, userId) });
  await db().insert(inbox).values([
    { userId, cardId: card.id, kind: "received", fromName: found.card.name },
    { userId: found.share.senderId, cardId: found.card.id, kind: "opened", fromName: me?.name ?? "Someone" },
  ]);
  return { card, own: false };
}

// "Send your card back", from a signed-in user's main card or a short form.
export async function replyToShare(code: string, input: CardInput, images: CardImages = {}) {
  const found = await getShare(code);
  if (!found || found.expired || found.card.kind !== "business") return null;
  const today = new Date().toISOString().slice(0, 10);
  const card = await createCard(found.share.senderId, { ...input, metOn: today }, "received", { images });
  await db().insert(inbox).values({ userId: found.share.senderId, cardId: card.id, kind: "received", fromName: card.name });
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
