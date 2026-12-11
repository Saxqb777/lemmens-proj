import { Suspense } from "react";
import { auth } from "@/auth";
import { getCard, listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { MyCardForm } from "./MyCardForm";

async function Me({ searchParams }: { searchParams: PageProps<"/me">["searchParams"] }) {
  const userId = await userIdOrRedirect();
  const sp = await searchParams;
  const id = typeof sp.id === "string" ? sp.id : undefined;
  const [card, industries, session] = await Promise.all([id ? getCard(userId, id) : null, listIndustries(), auth()]);
  const own = card?.isOwn && card.kind === "business" ? card : null;
  return (
    <MyCardForm
      id={own?.id}
      initial={
        own
          ? { name: own.name, title: own.title, company: own.company, phone: own.phone, email: own.email, website: own.website, industry: own.industry, num: own.num }
          : { name: session?.user?.name ?? "", title: "", company: "", phone: "", email: session?.user?.email ?? "", website: "", industry: "", num: 0 }
      }
      industries={industries.map((i) => ({ slug: i.slug, label: i.label, short: i.short, color: i.color }))}
    />
  );
}

export default function MePage(props: PageProps<"/me">) {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading…</div>}>
      <Me searchParams={props.searchParams} />
    </Suspense>
  );
}
