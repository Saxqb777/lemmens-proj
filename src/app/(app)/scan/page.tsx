import { Suspense } from "react";
import { listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { ScanFlow } from "./ScanFlow";

async function Scan({ searchParams }: { searchParams: PageProps<"/scan">["searchParams"] }) {
  await userIdOrRedirect();
  const [industries, sp] = await Promise.all([listIndustries(), searchParams]);
  return <ScanFlow mine={sp.mine === "1"} industries={industries.map((i) => ({ slug: i.slug, label: i.label, short: i.short, color: i.color }))} />;
}

export default function ScanPage(props: PageProps<"/scan">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#0f0f0e]" />}>
      <Scan searchParams={props.searchParams} />
    </Suspense>
  );
}
