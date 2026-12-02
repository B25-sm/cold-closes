"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/", label: "New" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/stats", label: "Stats" },
  { href: "/offer", label: "Offer" },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return null;

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
        <nav className="flex gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                pathname === n.href ? "bg-muted" : "text-muted-foreground"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {/* Wired up in later milestones: generations counter + provider badge */}
          <span id="gen-counter">Generations today: 0</span>
          <button onClick={logout} className="rounded-md px-2 py-2 underline">
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
