import { connection } from "next/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/auth";
import { getOwnCard, getShare, listIndustries } from "@/lib/data";
import { SharedCard } from "./SharedCard";

export async function generateMetadata({ params }: PageProps<"/c/[code]">): Promise<Metadata> {
  const { code } = await params;
  const found = await getShare(code);
  if (!found) return { title: "Card not found · CardDex" };
  return { title: `${found.card.name} · CardDex`, description: [found.card.title, found.card.company].filter(Boolean).join(", ") };
}

async function Shared({ params }: { params: PageProps<"/c/[code]">["params"] }) {
  const { code } = await params;
  await connection();
  const [found, session, industries] = await Promise.all([getShare(code), auth(), listIndustries()]);
  if (!found) notFound();
  const userId = session?.user?.id ?? null;
  const own = userId ? await getOwnCard(userId) : null;
  const ind = industries.find((i) => i.slug === found.card.industry);
  const c = found.card;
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
