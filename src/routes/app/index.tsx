import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createSample, listNotifications, listShipments } from "@/lib/meg/api";
import { formatKg, formatNgn, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import type { NotificationRow, ShipmentSummary } from "@/lib/meg/types";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, Empty, ErrorNote, Page, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Shipments · MEG Freight" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { me } = useMe();
  const [rows, setRows] = useState<ShipmentSummary[] | null>(null);
  const [notes, setNotes] = useState<NotificationRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    listShipments()
      .then(setRows)
      .catch((reason) => setError(messageOf(reason)));
    listNotifications()
      .then(setNotes)
      .catch(() => setNotes([]));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl tracking-tight">{me ? `Hello, ${me.fullName.split(" ")[0]}` : "Shipments"}</h1>
          <p className="mt-1 text-sm text-muted">Booking references, box numbers, charges, and alerts for this account.</p>
        </div>
        <Link to="/app/book" className="inline-flex h-11 items-center rounded-md bg-sea px-4 text-sm font-medium text-card">
          New booking
        </Link>
      </div>
      {me && !me.contactConfirmed ? (
        <p className="mt-4 rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn">
          Confirm your phone and email before a booking can be submitted.{" "}
          <Link to="/app/account" className="underline">
            Open account
          </Link>
        </p>
      ) : null}
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-3">
          {rows && rows.length === 0 ? (
            <div className="space-y-3">
              <Empty title="No shipments yet" body="Book air freight to the United States, or load one sample Lagos to Houston shipment to walk through intake." />
              <Button
                variant="secondary"
                disabled={busy || !me?.contactConfirmed}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  createSample()
                    .then(() => load())
                    .catch((reason) => setError(messageOf(reason)))
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? "Creating" : "Load a sample Lagos → Houston booking"}
              </Button>
            </div>
          ) : null}
          {rows?.map((row) => (
            <Link key={row.id} to="/app/shipments/$id" params={{ id: String(row.id) }} className="block rounded-xl border border-line bg-card p-4 hover:border-sea">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-sea">{row.reference ?? "Draft"}</span>
                <Badge tone={toneFor(row.status)}>{statusLabel(row.status)}</Badge>
                <Badge tone={toneFor(row.paymentStatus)}>{statusLabel(row.paymentStatus)}</Badge>
                {row.complianceStatus === "hold" ? <Badge tone="hold">Compliance hold</Badge> : null}
              </div>
              <p className="mt-2 font-display text-2xl">
                {row.senderCity || "Lagos"} → {row.recipientCity || row.destinationCountry}
              </p>
              <p className="mt-1 text-sm text-muted">
                {row.mode} · {row.doorToDoor ? "Door to door" : "Warehouse"} · {formatKg(row.verifiedWeightKg)} · {formatNgn(row.chargeNgn ?? row.quoteNgn)}
              </p>
              {row.boxIds.length ? <p className="mt-2 font-mono text-xs">{row.boxIds.join(" · ")}</p> : null}
            </Link>
          ))}
        </div>
        <aside className="rounded-xl border border-line bg-card p-4">
          <h2 className="font-display text-xl">Alerts</h2>
          <p className="mt-1 text-xs text-muted">In-app notices when status changes. Email and SMS stay queued to your confirmed contacts.</p>
          <ul className="mt-4 space-y-3">
            {notes.length === 0 ? <li className="text-sm text-muted">None yet.</li> : null}
            {notes.map((note) => (
              <li key={note.id} className="text-sm">
                <p>{note.message}</p>
                <p className="text-xs text-muted">{formatWhen(note.createdAt)}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </Page>
  );
}
