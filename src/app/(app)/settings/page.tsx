import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/auth";
import { IconBack } from "@/components/icons";
import { ThemePicker } from "@/components/Theme";
import { userIdOrRedirect } from "@/lib/session";

async function Guard() {
  await userIdOrRedirect();
  return null;
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6 px-5 pt-5">
      <Suspense fallback={null}>
        <Guard />
      </Suspense>
      <div className="flex items-center gap-3">
        <Link href="/me" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full border border-line">
          <IconBack size={18} />
        </Link>
        <h1 className="text-xl font-semibold">Appearance</h1>
      </div>
      <ThemePicker />
      <p className="text-sm leading-relaxed text-muted">Cards look the same in both themes, like real cards on a light or dark table. Only the app around them changes.</p>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/" });
        }}
      >
        <button className="btn btn-ghost w-full">Sign out</button>
      </form>
    </div>
  );
}
