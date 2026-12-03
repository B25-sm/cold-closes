"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useGenerationsToday, useLastProvider } from "@/lib/storage";
import { SyncBadge } from "@/components/sync-badge";

const NAV = [
  { href: "/", label: "New" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/call", label: "Call" },
  { href: "/stats", label: "Stats" },
  { href: "/offer", label: "Offer" },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const gens = useGenerationsToday();
  const last = useLastProvider();
  if (pathname === "/login") return null;

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2">
        <nav className="flex gap-0.5">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-md px-2.5 py-2 text-sm font-medium ${
                pathname === n.href ? "bg-muted" : "text-muted-foreground"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex w-full items-center justify-end gap-2 text-xs text-muted-foreground sm:w-auto">
          {last.provider && (
            <span className="rounded-full border px-2 py-0.5" title={last.model}>
              {last.provider}
            </span>
          )}
          <SyncBadge />
          <span>Generations today: {gens}</span>
          {process.env.NEXT_PUBLIC_AUTH_DISABLED !== "true" && <button onClick={logout} className="rounded-md px-2 py-2 underline">
            Log out
          </button>}
        </div>
      </div>
    </header>
  );
}
