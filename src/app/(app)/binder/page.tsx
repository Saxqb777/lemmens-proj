import { Suspense } from "react";
import { listCards, listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { BinderView } from "./BinderView";

async function Binder() {
  const userId = await userIdOrRedirect();
  const [cards, industries] = await Promise.all([listCards(userId), listIndustries()]);
  return (
    <BinderView
      cards={cards.map((c) => ({ id: c.id, name: c.name, title: c.title, company: c.company, industry: c.industry, tier: c.tier, num: c.num, imageUrl: c.imageUrl, metAt: c.metAt, note: c.note }))}
      industries={industries.map((i) => ({ slug: i.slug, label: i.label, short: i.short, color: i.color }))}
    />
  );
}

export default function BinderPage() {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading your binder…</div>}>
      <Binder />
    </Suspense>
  );
}
