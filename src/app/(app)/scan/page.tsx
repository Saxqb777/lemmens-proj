import { Suspense } from "react";
import { listIndustries } from "@/lib/data";
import { userIdOrRedirect } from "@/lib/session";
import { ScanFlow } from "./ScanFlow";

async function Scan() {
  await userIdOrRedirect();
  const industries = await listIndustries();
  return <ScanFlow industries={industries.map((i) => ({ slug: i.slug, label: i.label, short: i.short, color: i.color }))} />;
}

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#0f0f0e]" />}>
      <Scan />
    </Suspense>
  );
}
