import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth, signIn } from "@/auth";
import { LandingFan } from "@/components/LandingFan";

const SAMPLES = [
  { card: { name: "Lena Varga", title: "Partner", company: "Varga & Co. Legal", industry: "legal", tier: "standard", num: 7 }, industry: { slug: "legal", short: "Legal", color: "#8A94A3" }, rot: -14, x: -88, y: 18 },
  { card: { name: "Amira Haddad", title: "Chief Executive Officer", company: "Blue Meridian Shipping", industry: "shipping", tier: "foil", num: 1 }, industry: { slug: "shipping", short: "Shipping", color: "#4A7BD0" }, rot: -2, x: 0, y: -8 },
  { card: { name: "Raj Mehta", title: "Head of Product", company: "Nimbus Cloud", industry: "tech", tier: "embossed", num: 21 }, industry: { slug: "tech", short: "Tech", color: "#8B6FD6" }, rot: 11, x: 88, y: 22 },
];

async function SignedInRedirect() {
  await connection();
  const session = await auth();
  if (session?.user?.id) redirect("/binder");
  return null;
}

export default function Landing() {
  return (
    <main className="grain relative mx-auto flex min-h-dvh max-w-md flex-col overflow-hidden px-6 pb-10 pt-12">
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
      <span className="text-[17px] font-semibold tracking-tight">CardDex</span>
      <LandingFan samples={SAMPLES} />
      <h1 className="text-[32px] font-semibold leading-[1.1] tracking-tight">Every business card you get, kept like a collectible.</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Snap a card. CardDex reads it, files it by industry, and saves the contact to your phone in one tap. Share yours by QR or link, even with people who don&apos;t have the app.
      </p>
      <form
        className="mt-auto pt-10"
        action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/binder" });
        }}
      >
        <button className="btn btn-primary w-full">Continue with Google</button>
        <p className="pt-3 text-center text-[13px] text-muted">
          <Link href="/privacy" className="underline underline-offset-4">Privacy</Link>
        </p>
      </form>
    </main>
  );
}
