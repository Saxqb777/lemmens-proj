import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth, signIn } from "@/auth";
import { CardFace } from "@/components/CardFace";

const SAMPLES = [
  { card: { name: "Amira Haddad", title: "Chief Executive Officer", company: "Blue Meridian Shipping", industry: "shipping", tier: "foil", num: 1 }, industry: { slug: "shipping", short: "Shipping", color: "#4A7BD0" }, rot: -7, x: -70 },
  { card: { name: "Raj Mehta", title: "Head of Product", company: "Nimbus Cloud", industry: "tech", tier: "embossed", num: 21 }, industry: { slug: "tech", short: "Tech", color: "#8B6FD6" }, rot: 6, x: 70 },
];

async function SignedInRedirect() {
  await connection();
  const session = await auth();
  if (session?.user?.id) redirect("/binder");
  return null;
}

export default function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 pt-12">
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
      <span className="text-[17px] font-semibold tracking-tight">CardDex</span>
      <div className="relative my-10 flex h-[300px] items-center justify-center">
        {SAMPLES.map((s) => (
          <div key={s.card.num} className="absolute" style={{ width: 180, transform: `translateX(${s.x}px) rotate(${s.rot}deg)` }}>
            <CardFace card={s.card} industry={s.industry} shine={s.card.tier === "foil" ? 0.3 : 0} />
          </div>
        ))}
      </div>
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
      </form>
    </main>
  );
}
