import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";

// For pages behind login: sends signed-out visitors to the landing page.
export async function userIdOrRedirect() {
  await connection();
  const session = await auth();
  const id = session?.user?.id;
  if (!id) redirect("/");
  return id;
}
