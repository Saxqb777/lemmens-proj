import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { auth, signIn, signOut } from "@/auth";
import { IconBack } from "@/components/icons";
import { PinSettings } from "@/components/PinSettings";
import { StylePicker } from "@/components/Look";
import { ThemePicker } from "@/components/Theme";
import { userIdOrRedirect } from "@/lib/session";

const FRESH_MS = 10 * 60_000;

function isFresh(signedInAt: unknown) {
  return typeof signedInAt === "number" && Date.now() - signedInAt < FRESH_MS;
}

async function Pin() {
  await userIdOrRedirect();
  await connection();
  const session = await auth();
  const fresh = isFresh(session?.signedInAt);
  return (
    <PinSettings
      fresh={fresh}
      forgot={
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/settings" });
          }}
        >
          <button className="w-full py-2 text-sm text-muted underline underline-offset-4">Forgot PIN? Sign in again to reset it</button>
        </form>
      }
    />
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6 px-5 pt-5">
      <div className="flex items-center gap-3">
        <Link href="/wallet" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
          <IconBack size={18} />
        </Link>
        <h1 className="display text-[28px]">Settings</h1>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Style</h2>
        <StylePicker />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Light or dark</h2>
        <ThemePicker />
        <p className="text-sm leading-relaxed text-muted">Cards look the same in both themes, like real cards on a light or dark table. Only the app around them changes.</p>
      </section>
      <Suspense fallback={null}>
        <Pin />
      </Suspense>
      <form
        className="border-t border-divider pt-5"
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/" });
        }}
      >
        <button className="btn btn-ghost w-full">Sign out</button>
        <Link href="/privacy" className="mt-4 block text-center text-[13px] text-muted underline underline-offset-4">Privacy</Link>
      </form>
    </div>
  );
}
