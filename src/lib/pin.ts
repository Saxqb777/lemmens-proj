import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const { users } = schema;

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export const validPin = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4,6}$/.test(pin);

async function hashPin(pin: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pin, salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function matches(pin: string, stored: string) {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const hash = await scrypt(pin, Buffer.from(saltHex, "hex"), 32);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(expected, hash);
}

export async function pinStatus(userId: string) {
  const u = await db().query.users.findFirst({ where: eq(users.id, userId) });
  const lockedFor = u?.pinLockedUntil ? Math.max(0, u.pinLockedUntil.getTime() - Date.now()) : 0;
  return { hasPin: Boolean(u?.pinHash), lockedMinutes: Math.ceil(lockedFor / 60000) };
}

export async function setPin(userId: string, pin: string) {
  await db().update(users).set({ pinHash: await hashPin(pin), pinFails: 0, pinLockedUntil: null }).where(eq(users.id, userId));
}

// Checks a PIN, counting wrong tries. Five wrong tries lock sharing for 15 minutes.
export async function checkPin(userId: string, pin: unknown): Promise<{ ok: true } | { ok: false; error: string; noPin?: boolean }> {
  const u = await db().query.users.findFirst({ where: eq(users.id, userId) });
  if (!u?.pinHash) return { ok: false, error: "Create a PIN first.", noPin: true };
  if (u.pinLockedUntil && u.pinLockedUntil.getTime() > Date.now()) {
    const mins = Math.ceil((u.pinLockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  }
  if (validPin(pin) && (await matches(pin, u.pinHash))) {
    if (u.pinFails) await db().update(users).set({ pinFails: 0, pinLockedUntil: null }).where(eq(users.id, userId));
    return { ok: true };
  }
  const fails = u.pinFails + 1;
  const lock = fails >= MAX_FAILS;
  await db()
    .update(users)
    .set({ pinFails: lock ? 0 : fails, pinLockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null })
    .where(eq(users.id, userId));
  if (lock) return { ok: false, error: `Too many wrong tries. Sharing is locked for ${LOCK_MINUTES} minutes.` };
  const left = MAX_FAILS - fails;
  return { ok: false, error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` };
}
