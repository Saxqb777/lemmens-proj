"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBinder, IconScan, IconShare } from "./icons";

export function BottomNav() {
  const path = usePathname();
  if (path.startsWith("/scan")) return null;
  const item = (href: string, label: string, Icon: typeof IconBinder) => {
    const on = path.startsWith(href);
    return (
      <Link href={href} className={`flex w-20 flex-col items-center gap-1 text-[11px] font-semibold ${on ? "text-text" : "text-muted"}`}>
        <Icon size={22} />
        {label}
      </Link>
    );
  };
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-bg"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 10px)" }}
    >
      <div className="mx-auto flex max-w-md items-center justify-around pt-2.5">
        {item("/binder", "Binder", IconBinder)}
        <Link href="/scan" aria-label="Scan a card" className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent">
          <IconScan size={26} />
        </Link>
        {item("/share", "Share", IconShare)}
      </div>
    </nav>
  );
}
