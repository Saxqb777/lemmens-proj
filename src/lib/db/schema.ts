import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Industries are shared by everyone. New ones are created when the AI meets a new kind of business.
export const industries = pgTable("industries", {
  slug: text("slug").primaryKey(),
  label: text("label").notNull(),
  short: text("short").notNull(),
  color: text("color").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    num: integer("num").notNull(),
    isOwn: boolean("is_own").notNull().default(false),
    name: text("name").notNull(),
    title: text("title").notNull().default(""),
    company: text("company").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    website: text("website").notNull().default(""),
    address: text("address").notNull().default(""),
    industry: text("industry").notNull().references(() => industries.slug),
    tier: text("tier").notNull().default("standard"),
    imageUrl: text("image_url"),
    backImageUrl: text("back_image_url"),
    metAt: text("met_at").notNull().default(""),
    metOn: text("met_on").notNull().default(""),
    note: text("note").notNull().default(""),
    source: text("source").notNull().default("scan"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cards_owner_idx").on(t.ownerId)],
);

export const shares = pgTable("shares", {
  code: text("code").primaryKey(),
  cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  askBack: boolean("ask_back").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Drives the "a card just arrived" animation, and "someone saved your card" notes.
export const inbox = pgTable(
  "inbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").references(() => cards.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "received" | "opened"
    fromName: text("from_name").notNull().default(""),
    seen: boolean("seen").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("inbox_user_idx").on(t.userId)],
);

export type Card = typeof cards.$inferSelect;
export type Industry = typeof industries.$inferSelect;
