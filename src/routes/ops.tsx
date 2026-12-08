import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";
import { Page } from "@/components/meg/ui";
import type { Caps } from "@/lib/meg/types";

export const Route = createFileRoute("/ops")({
  component: OpsLayout,
});

const TABS: { to: "/ops" | "/ops/finance" | "/ops/sea" | "/ops/farms" | "/ops/control"; label: string; cap?: keyof Caps }[] = [
  { to: "/ops", label: "Queue" },
  { to: "/ops/finance", label: "Finance", cap: "finance" },
  { to: "/ops/sea", label: "Sea", cap: "sea" },
  { to: "/ops/farms", label: "Farms", cap: "farms" },
  { to: "/ops/control", label: "Control", cap: "rates" },
];

function OpsLayout() {
  const { user, isPending, me } = useMe();
  if (isPending || (user && !me)) return <div className="min-h-screen bg-paper" />;
  if (!user) return <RedirectToSignIn />;
  if (!me?.caps.ops) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteHeader me={me} />
        <Page>
          <h1 className="font-display text-3xl">Staff access only</h1>
          <p className="mt-2 max-w-lg text-sm text-muted">
            Operations is for MEG staff. Your account is a customer account, so you can book, pay for and track
            shipments from your dashboard. If you work at MEG, ask a super admin to invite your work email.
          </p>
          <Link to="/app" className="mt-4 inline-block text-sm text-sea">
            Back to shipments
          </Link>
        </Page>
      </div>
    );
  }
  const tabs = TABS.filter((tab) => !tab.cap || me.caps[tab.cap] || me.caps.staff);
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pt-4 sm:px-6">
        {tabs.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className="shrink-0 rounded-md px-3 py-2 text-sm text-ink-soft hover:bg-card-2"
            activeOptions={{ exact: tab.to === "/ops" }}
            activeProps={{ className: "shrink-0 rounded-md bg-card px-3 py-2 text-sm font-medium text-ink" }}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <Outlet />
    </div>
  );
}
