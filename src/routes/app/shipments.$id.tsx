import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getShipment, recordPayment } from "@/lib/meg/api";
import { formatKg, formatNgn, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import type { Shipment } from "@/lib/meg/types";
import { Badge, Button, ErrorNote, Field, Page, SelectInput, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/app/shipments/$id")({
  component: ShipmentPage,
});

function ShipmentPage() {
  const { id } = Route.useParams();
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [error, setError] = useState("");
  const [method, setMethod] = useState("transfer");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    getShipment({ data: { id: Number(id) } })
      .then(setShipment)
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the route id changes
  }, [id]);

  if (!shipment) {
    return (
      <Page>
        <ErrorNote>{error}</ErrorNote>
        {!error ? <p className="text-sm text-muted">Loading shipment…</p> : null}
      </Page>
    );
  }

  const snapshot = shipment.rateSnapshot ? (JSON.parse(shipment.rateSnapshot) as Record<string, number>) : null;

  return (
    <Page>
      <p className="font-mono text-sm text-sea">{shipment.reference ?? "Draft"}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h1 className="font-display text-4xl tracking-tight">
          {shipment.sender.city} → {shipment.recipient.city}
        </h1>
        <Badge tone={toneFor(shipment.status)}>{statusLabel(shipment.status)}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted">
        {shipment.mode} · {shipment.doorToDoor ? "Door to door is included in the agreed fare" : "Warehouse collection — doorstep is not included"} · {shipment.destinationCountry}
      </p>
      {shipment.status === "draft" ? (
        <Link to="/app/book" search={{ draft: shipment.id }} className="mt-3 inline-block text-sm text-sea">
          Continue this draft
        </Link>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">Declaration</h2>
            <ul className="mt-3 space-y-3">
              {shipment.items.map((item) => (
                <li key={item.id} className="border-b border-line pb-3 last:border-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">
                      {item.quantity} × {item.description}
                    </p>
                    <Badge tone={toneFor(item.classification)}>{statusLabel(item.classification)}</Badge>
                  </div>
                  <p className="text-sm text-muted">{item.classificationReason}</p>
                  <p className="text-sm text-ink-soft">{formatNgn(item.declaredValueNgn)}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">People</h2>
            <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
              <p>
                <span className="block font-medium">Sender</span>
                {shipment.sender.name}
                <br />
                {shipment.sender.line1}, {shipment.sender.city}, {shipment.sender.state}
                <br />
                {shipment.sender.phone}
              </p>
              <p>
                <span className="block font-medium">Recipient — no MEG account required</span>
                {shipment.recipient.name}
                <br />
                {shipment.recipient.line1}, {shipment.recipient.city}, {shipment.recipient.state} {shipment.recipient.postal}
                <br />
                {shipment.recipient.phone}
              </p>
            </div>
          </section>
          <section className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">Tracking</h2>
            <ol className="mt-4 space-y-4 border-l border-line pl-4">
              {shipment.events.map((event) => (
                <li key={event.id}>
                  <p className="text-sm font-medium">{event.label}</p>
                  <p className="text-xs text-muted">
                    {event.location} · {formatWhen(event.createdAt)}
                  </p>
                  {event.note ? <p className="text-sm text-ink-soft">{event.note}</p> : null}
                </li>
              ))}
            </ol>
            {shipment.carrierTracking ? (
              <p className="mt-4 text-sm">
                Carrier {shipment.carrierName || "tracking"} · <span className="font-mono">{shipment.carrierTracking}</span>
              </p>
            ) : null}
            {shipment.delivery ? (
              <p className="mt-3 text-sm text-ok">
                Received by {shipment.delivery.receiverName}. {shipment.delivery.note}
              </p>
            ) : null}
          </section>
        </div>
        <aside className="space-y-4">
          <section className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">Charge</h2>
            {shipment.quoteNgn != null && shipment.chargeNgn == null ? (
              <p className="mt-2 text-sm">Estimate {formatNgn(shipment.quoteNgn)}. The confirmed charge follows the scale.</p>
            ) : null}
            <p className="mt-2 font-display text-3xl tabular-nums">{formatNgn(shipment.chargeNgn)}</p>
            <p className="text-sm text-muted">Verified weight {formatKg(shipment.verifiedWeightKg)}</p>
            {snapshot && "chargeableKg" in snapshot ? (
              <p className="mt-2 text-xs text-muted">
                Chargeable {snapshot.chargeableKg} kg · rate {formatNgn(snapshot.rate)} · minimum {formatNgn(snapshot.minimum)}
              </p>
            ) : null}
            <p className="mt-2 text-sm text-ink-soft">{shipment.dutiesNote}</p>
            {shipment.invoice ? (
              <p className="mt-3 font-mono text-xs">
                {shipment.invoice.number} · {statusLabel(shipment.invoice.status)}
              </p>
            ) : null}
            {shipment.chargeNgn != null && shipment.paymentStatus !== "verified" ? (
              <form
                className="mt-4 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setBusy(true);
                  setError("");
                  recordPayment({ data: { id: shipment.id, method, reference } })
                    .then(() => {
                      setReference("");
                      load();
                    })
                    .catch((reason) => setError(messageOf(reason)))
                    .finally(() => setBusy(false));
                }}
              >
                {shipment.bank ? (
                  <div className="rounded-lg bg-foam p-3 text-sm text-sea-deep">
                    <p className="font-medium">{shipment.bank.name}</p>
                    <p>{shipment.bank.bank}</p>
                    <p className="font-mono">{shipment.bank.number}</p>
                    <p className="mt-1">{shipment.bank.note}</p>
                  </div>
                ) : null}
                <Field label="Method">
                  <SelectInput value={method} onChange={(event) => setMethod(event.target.value)}>
                    <option value="transfer">Bank transfer</option>
                    <option value="card">Card reference for finance</option>
                    <option value="cash">Cash at intake</option>
                  </SelectInput>
                </Field>
                <Field label="Transaction reference">
                  <TextInput value={reference} onChange={(event) => setReference(event.target.value)} />
                </Field>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Sending" : "Submit payment for confirmation"}
                </Button>
                <p className="text-xs text-muted">Finance confirms the credit before a box number is issued. This screen does not charge a card by itself.</p>
              </form>
            ) : null}
            {shipment.payments.map((payment) => (
              <p key={payment.id} className="mt-2 text-sm">
                {payment.method} {payment.reference} · {statusLabel(payment.status)}
              </p>
            ))}
            {shipment.paymentStatus === "verified" && shipment.invoice ? (
              <p className="mt-3 text-sm text-ok">Receipt {shipment.invoice.number} is paid. Keep the reference above as your record.</p>
            ) : null}
          </section>
          <section className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">Boxes</h2>
            {shipment.boxIds.length === 0 ? <p className="mt-2 text-sm text-muted">Not assigned yet.</p> : null}
            <ul className="mt-2 space-y-2">
              {shipment.pieces.map((piece) => (
                <li key={piece.id} className="text-sm">
                  <span className="font-mono">{piece.boxId ?? "Pending"}</span>
                  <span className="text-muted"> · {formatKg(piece.weightKg)} · {piece.lengthCm}×{piece.widthCm}×{piece.heightCm} cm</span>
                </li>
              ))}
            </ul>
          </section>
          {shipment.dropoffDeadline ? (
            <section className="rounded-xl border border-line bg-card p-4 text-sm">
              <h2 className="font-display text-xl">Drop-off</h2>
              <p className="mt-2">MEG Lagos Intake, 14 Adebanjo Close, Isolo.</p>
              <p className="mt-1 text-ink-soft">{shipment.dropoffDeadline}</p>
              <p className="mt-2 text-muted">Bring the goods that match this declaration and quote {shipment.reference}.</p>
            </section>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
        </aside>
      </div>
    </Page>
  );
}
