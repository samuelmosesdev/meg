import { createFileRoute, Outlet, Link } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, isPending, me } = useMe();
  if (isPending) return <div className="min-h-screen bg-paper" />;
  if (!user) return <RedirectToSignIn />;
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pt-4 sm:px-6">
        <Tab to="/app">Shipments</Tab>
        <Tab to="/app/book">New booking</Tab>
        <Tab to="/app/addresses">Addresses</Tab>
        <Tab to="/app/farms">Farms</Tab>
        <Tab to="/app/account">Account</Tab>
      </div>
      <Outlet />
    </div>
  );
}

function Tab({ to, children }: { to: "/app" | "/app/book" | "/app/addresses" | "/app/farms" | "/app/account"; children: string }) {
  return (
    <Link to={to} className="shrink-0 rounded-md px-3 py-2 text-sm text-ink-soft hover:bg-card-2" activeProps={{ className: "shrink-0 rounded-md bg-card px-3 py-2 text-sm font-medium text-ink" }}>
      {children}
    </Link>
  );
}
