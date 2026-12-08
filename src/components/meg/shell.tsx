import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { UserButton, SignedOut } from "@/lib/auth/gates";
import type { Me } from "@/lib/meg/types";
import { roleLabel } from "@/lib/meg/format";
import { Mark } from "./ui";
import { cn } from "./cn";

type NavItem = { to: string; label: string };

function navFor(me?: Me | null): NavItem[] {
  const items: NavItem[] = [
    { to: "/checker", label: "Item check" },
    { to: "/track", label: "Track" },
    { to: "/app/book", label: "Book" },
  ];
  if (me) items.push({ to: "/app", label: "Shipments" });
  if (me?.caps.ops) items.push({ to: "/ops", label: "Operations" });
  return items;
}

export function SiteHeader({ me }: { me?: Me | null }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const items = navFor(me);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={cn(
        "no-print sticky top-0 z-30 border-b backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300",
        scrolled || open
          ? "border-line bg-paper/90 shadow-[0_6px_20px_-14px_rgb(20_54_76/0.4)]"
          : "border-transparent bg-paper/60",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
        <Link to="/" className="group flex items-center gap-2" onClick={() => setOpen(false)}>
          <Mark className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
          <span className="font-display text-lg font-medium tracking-tight">MEG</span>
        </Link>
        <nav className="ml-auto hidden items-center gap-1 text-sm md:flex" aria-label="Main">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-md px-3 py-2 text-ink-soft transition-colors hover:bg-card-2 hover:text-ink"
              activeProps={{ className: "bg-foam text-sea-deep font-medium" }}
              activeOptions={{ exact: item.to === "/app" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-2">
          <div className="hidden sm:block">
            {me ? <p className="mb-1 text-right text-xs text-muted">{roleLabel(me.role)}</p> : null}
            <UserButton />
            <SignedOut>
              <Link
                to="/login"
                className="btn-shine inline-flex h-10 items-center rounded-md bg-sea px-4 text-sm font-medium text-card transition-colors hover:bg-sea-deep"
              >
                Sign in
              </Link>
            </SignedOut>
          </div>
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
            className="grid size-11 place-items-center rounded-md border border-line bg-card text-ink md:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <div
        id="mobile-nav"
        className={cn(
          "grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out md:hidden",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0">
          <nav className="mx-auto max-w-6xl space-y-1 px-4 pb-4 pt-1 sm:px-6" aria-label="Mobile">
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                tabIndex={open ? 0 : -1}
                className="flex h-12 items-center justify-between rounded-md px-3 text-base text-ink hover:bg-card-2"
                activeProps={{ className: "bg-foam font-medium text-sea-deep" }}
                activeOptions={{ exact: item.to === "/app" }}
              >
                {item.label}
                <ArrowRight className="size-4 text-muted" />
              </Link>
            ))}
            <div className="pt-2 sm:hidden">
              <UserButton />
              <SignedOut>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  tabIndex={open ? 0 : -1}
                  className="flex h-12 w-full items-center justify-center rounded-md bg-sea text-base font-medium text-card"
                >
                  Sign in
                </Link>
              </SignedOut>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="no-print relative mt-20 overflow-hidden bg-sea-deep text-sky">
      <div
        className="dot-grid pointer-events-none absolute inset-0 opacity-20 [filter:invert(1)]"
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <Mark />
            <p className="font-display text-xl text-card">MEG Freight</p>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-sky/80">
            Nigeria to the United States, door to door after the agreed payment. The item checker is
            a screening aid, not a customs ruling. Duties and taxes are excluded.
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-sky/60">Ship</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link to="/app/book" className="text-card hover:underline">
                Book air freight
              </Link>
            </li>
            <li>
              <Link to="/checker" className="text-card hover:underline">
                Can this travel?
              </Link>
            </li>
            <li>
              <Link to="/track" className="text-card hover:underline">
                Track a shipment
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-sky/60">Company</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link to="/terms" className="text-card hover:underline">
                Service terms
              </Link>
            </li>
            <li>
              <Link to="/login" className="text-card hover:underline">
                Sign in
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-sky/60 sm:px-6">
          © {new Date().getFullYear()} MEG Freight. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
