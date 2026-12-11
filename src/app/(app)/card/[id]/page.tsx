import { notFound } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { activeShares, clientImages, getCard, listIndustries } from "@/lib/data";
import { isPersonal } from "@/lib/kinds";
import { userIdOrRedirect } from "@/lib/session";
import { CardDetail } from "./CardDetail";

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const userId = await userIdOrRedirect();
  const { id } = await params;
  const [card, industries] = await Promise.all([getCard(userId, id), listIndustries()]);
  if (!card) notFound();
  const ind = industries.find((i) => i.slug === card.industry) ?? null;
  const links = card.isOwn && isPersonal(card.kind) ? await activeShares(userId, card.id) : [];
  const imgs = clientImages(card);
  return (
    <CardDetail
      card={{
        id: card.id,
        kind: card.kind,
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
        docLabel: card.docLabel,
        docNumber: card.docNumber,
        expiresOn: card.expiresOn,
        metAt: card.metAt,
        metOn: card.metOn,
        note: card.note,
        isOwn: card.isOwn,
        isPrimary: card.isPrimary,
        ...imgs,
      }}
      links={links.map((l) => ({ code: l.code, expiresAt: l.expiresAt?.toISOString() ?? null }))}
      industry={ind ? { slug: ind.slug, label: ind.label, short: ind.short, color: ind.color } : null}
    />
  );
}

export default function CardPage(props: PageProps<"/card/[id]">) {
  return (
    <Suspense
      fallback={
        <ViewTransition exit="slide-down" default="none">
          <div className="p-5 text-muted">Loading card…</div>
        </ViewTransition>
      }
    >
      <ViewTransition enter="slide-up" default="none">
        <Detail params={props.params} />
      </ViewTransition>
    </Suspense>
  );
}
