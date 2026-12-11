import { Suspense } from "react";
import { getOwnCard, listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { auth } from "@/auth";
import { MyCardForm } from "./MyCardForm";

async function Me() {
  const userId = await userIdOrRedirect();
  const [own, industries, session] = await Promise.all([getOwnCard(userId), listIndustries(), auth()]);
  return (
    <MyCardForm
      initial={
        own
          ? { name: own.name, title: own.title, company: own.company, phone: own.phone, email: own.email, website: own.website, industry: own.industry, num: own.num }
          : { name: session?.user?.name ?? "", title: "", company: "", phone: "", email: session?.user?.email ?? "", website: "", industry: "", num: 1 }
      }
      exists={Boolean(own)}
      industries={industries.map((i) => ({ slug: i.slug, label: i.label, short: i.short, color: i.color }))}
    />
  );
}

export default function MePage() {
  return (
    <Suspense fallback={<div className="p-5 text-muted">Loading…</div>}>
      <Me />
    </Suspense>
  );
}
