"use server";

import { signIn } from "@/auth";

export async function signInFromShare(code: string) {
  await signIn("google", { redirectTo: `/c/${encodeURIComponent(code)}` });
}
