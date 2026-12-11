import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCard, listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { CardDetail } from "./CardDetail";

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const userId = await userIdOrRedirect();
  const { id } = await params;
  const [card, industries] = await Promise.all([getCard(userId, id), listIndustries()]);
  if (!card) notFound();
  const ind = industries.find((i) => i.slug === card.industry) ?? null;
  return (
    <CardDetail
      card={{
        id: card.id,
        name: card.name,
        title: card.title,
        company: card.company,
        phone: card.phone,
        email: card.email,
        website: card.website,
        address: card.address,
        industry: card.industry,
        tier: card.tier,
        num: card.num,
        imageUrl: card.imageUrl,
        backImageUrl: card.backImageUrl,
        metAt: card.metAt,
        metOn: card.metOn,
        note: card.note,
        isOwn: card.isOwn,
      }}
      industry={ind ? { slug: ind.slug, label: ind.label, short: ind.short, color: ind.color } : null}
    />
  );
}

export default function CardPage(props: PageProps<"/card/[id]">) {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading card…</div>}>
      <Detail params={props.params} />
    </Suspense>
  );
}
