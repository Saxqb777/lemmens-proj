import { Suspense } from "react";
import { clientImages, listIndustries, listOwnCards } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { WalletView } from "./WalletView";

async function Wallet() {
  const userId = await userIdOrRedirect();
  const [cards, industries] = await Promise.all([listOwnCards(userId), listIndustries()]);
  return (
    <WalletView
      cards={cards.map((c) => ({
        id: c.id,
        kind: c.kind,
        name: c.name,
        title: c.title,
        company: c.company,
        industry: c.industry,
        tier: c.tier,
        num: c.num,
        docLabel: c.docLabel,
        docNumber: c.docNumber,
        expiresOn: c.expiresOn,
        isPrimary: c.isPrimary,
        imageUrl: clientImages(c).imageUrl,
      }))}
      industries={industries.map((i) => ({ slug: i.slug, short: i.short, color: i.color }))}
    />
  );
}

export default function WalletPage() {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading…</div>}>
      <Wallet />
    </Suspense>
  );
}
