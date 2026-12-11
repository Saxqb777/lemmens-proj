"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { IconBinder, IconScan, IconWallet } from "./icons";

export function BottomNav() {
  const path = usePathname();
  if (path.startsWith("/scan")) return null;
  const item = (href: string, label: string, Icon: typeof IconBinder) => {
    const on = href === "/wallet" ? ["/wallet", "/me", "/settings"].some((p) => path.startsWith(p)) : path.startsWith(href) || path.startsWith("/card");
    return (
      <Link href={href} className={`relative flex w-20 flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${on ? "text-text" : "text-muted"}`}>
        <Icon size={22} />
        {label}
        {on && <motion.span layoutId="nav-dot" className="absolute -bottom-1.5 h-1 w-1 rounded-full bg-accent" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
      </Link>
    );
  };
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-bg/85 backdrop-blur-xl"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 10px)" }}
    >
      <div className="mx-auto flex max-w-md items-center justify-around pt-2.5">
        {item("/binder", "Binder", IconBinder)}
        <Link href="/scan" aria-label="Scan a card" className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_6px_20px_color-mix(in_srgb,var(--accent)_45%,transparent)] transition-transform active:scale-90">
          <IconScan size={26} />
        </Link>
        {item("/wallet", "My cards", IconWallet)}
      </div>
    </nav>
  );
}
