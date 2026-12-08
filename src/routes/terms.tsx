import { createFileRoute } from "@tanstack/react-router";
import { SiteFooter, SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";
import { Page } from "@/components/meg/ui";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms · MEG Freight" }] }),
  component: Terms,
});

function Terms() {
  const { me } = useMe();
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <Page className="max-w-3xl space-y-4 text-sm text-ink-soft">
        <h1 className="font-display text-4xl tracking-tight text-ink">Service terms</h1>
        <p>
          Door-to-door air freight includes contracted MEG final-mile delivery in the United States after the agreed payment is confirmed in Nigeria. Customs duties, taxes, storage, and exceptional inspection charges are excluded unless a written quote says otherwise.
        </p>
        <p>
          The item checker is an advance screening tool. It is not a promise that a carrier or customs authority will accept the goods. Route rules, staff review, and later regulation changes all apply.
        </p>
        <p>
          Food and agricultural shipments to the United States may need permits, prior notice, or importer documents. MEG can hold or refuse them.
        </p>
        <p>
          Worldwide shipments may be handed to a carrier such as DHL. Tracking numbers are attached by staff. Coverage depends on the commercial account and the destination, not on this screen alone.
        </p>
        <p>
          Public tracking shows status, city, and box numbers. It does not show full addresses or phone numbers. Weight, payment, and status changes are written to an audit log with the staff member and the time.
        </p>
        <p>Booking references look like MEG-AIR-2026-000001. Box numbers look like MEG-NG-US-0000001-B01. One booking can hold several boxes.</p>
      </Page>
      <SiteFooter />
    </div>
  );
}
