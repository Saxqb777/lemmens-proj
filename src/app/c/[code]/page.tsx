import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/auth";
import { clientImages, getPrimaryCard, getShare, listIndustries } from "@/lib/data";
import { isPersonal } from "@/lib/kinds";
import { PrivateCard } from "./PrivateCard";
import { SharedCard } from "./SharedCard";

export async function generateMetadata({ params }: PageProps<"/c/[code]">): Promise<Metadata> {
  const { code } = await params;
  const found = await getShare(code);
  if (!found) return { title: "Card not found · CardDex" };
  if (found.expired) return { title: "Link expired · CardDex" };
  if (isPersonal(found.card.kind)) return { title: "Shared privately · CardDex", robots: { index: false } };
  return { title: `${found.card.name} · CardDex`, description: [found.card.title, found.card.company].filter(Boolean).join(", ") };
}

function Expired() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">This link has expired</h1>
      <p className="text-sm leading-relaxed text-muted">It ran out or the owner cancelled it. Ask them to send a new one.</p>
      <Link href="/" className="pt-2 text-sm underline underline-offset-4">What is CardDex?</Link>
    </div>
  );
}

async function Shared({ params }: { params: PageProps<"/c/[code]">["params"] }) {
  const { code } = await params;
  await connection();
  const [found, session, industries] = await Promise.all([getShare(code), auth(), listIndustries()]);
  if (!found) notFound();
  if (found.expired) return <Expired />;
  const c = found.card;
  const userId = session?.user?.id ?? null;

  if (isPersonal(c.kind)) {
    const img = clientImages(c, code);
    return (
      <PrivateCard
        senderName={found.senderName}
        expiresAt={found.share.expiresAt ? found.share.expiresAt.toISOString() : null}
        card={{ kind: c.kind, name: c.name, company: c.company, docLabel: c.docLabel, docNumber: c.docNumber, expiresOn: c.expiresOn, imageUrl: img.imageUrl }}
        backImageUrl={img.backImageUrl}
      />
    );
  }

  const own = userId ? await getPrimaryCard(userId) : null;
  const ind = industries.find((i) => i.slug === c.industry);
  return (
    <SharedCard
      code={code}
      senderName={found.senderName}
      askBack={found.share.askBack}
      signedIn={Boolean(userId)}
      isSender={userId === found.share.senderId}
      hasOwnCard={Boolean(own)}
      card={{ name: c.name, title: c.title, company: c.company, industry: c.industry, tier: c.tier, num: c.num, imageUrl: c.imageUrl, phone: c.phone, email: c.email, website: c.website }}
      industry={ind ? { slug: ind.slug, short: ind.short, color: ind.color } : null}
    />
  );
}

export default function SharedPage(props: PageProps<"/c/[code]">) {
  return (
    <main className="mx-auto min-h-dvh max-w-md">
      <Suspense fallback={<div className="p-5 text-muted">Opening card…</div>}>
        <Shared params={props.params} />
      </Suspense>
    </main>
  );
}
