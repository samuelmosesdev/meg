import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { saveBatch, seaDesk } from "@/lib/meg/api";
import { formatKg, messageOf } from "@/lib/meg/format";
import { Button, Empty, ErrorNote, Field, Page, SelectInput, TextInput } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/sea")({
  head: () => ({ meta: [{ title: "Sea freight · MEG Freight" }] }),
  component: SeaDesk,
});

type Desk = Awaited<ReturnType<typeof seaDesk>>;

function SeaDesk() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [code, setCode] = useState("");
  const [vesselCode, setVesselCode] = useState("");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    seaDesk()
      .then((next) => {
        setDesk(next);
        if (!vesselCode && next.vessels[0]) setVesselCode(next.vessels[0].code);
      })
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    saveBatch({ data: { code, vesselCode, notes, bookingIds: picked } })
      .then(() => {
        setCode("");
        setNotes("");
        setPicked([]);
        load();
      })
      .catch((reason) => setError(messageOf(reason)))
      .finally(() => setBusy(false));
  }

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">Sea consolidation</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">January vessels stay published. Group accepted sea bookings into one batch and manifest.</p>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-display text-xl">Schedules</h2>
          {desk?.vessels.map((vessel) => (
            <article key={vessel.id} className="rounded-xl border border-line bg-card p-4">
              <p className="font-mono text-sm text-sea">{vessel.code}</p>
              <p className="font-display text-2xl">{vessel.vessel}</p>
              <p className="text-sm text-muted">
                Cutoff {vessel.cutoff} · departs {vessel.etd} · arrives {vessel.eta}
              </p>
            </article>
          ))}
          <h2 className="pt-2 font-display text-xl">Not yet batched</h2>
          {desk && desk.loose.length === 0 ? <Empty title="No loose sea cargo" body="Sea bookings appear here after a customer submits them." /> : null}
          {desk?.loose.map((row) => (
            <label key={row.id} className="flex items-center gap-3 rounded-xl border border-line bg-card p-4">
              <input
                type="checkbox"
                checked={picked.includes(row.id)}
                onChange={(event) =>
                  setPicked((current) => (event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id)))
                }
              />
              <span>
                <Link to="/ops/jobs/$id" params={{ id: String(row.id) }} className="font-mono text-sm text-sea">
                  {row.reference}
                </Link>
                <span className="block text-sm text-muted">
                  {row.city} · {formatKg(row.weightKg)}
                </span>
              </span>
            </label>
          ))}
        </section>
        <div className="space-y-4">
          <form className="space-y-3 rounded-xl border border-line bg-card p-4" onSubmit={submit}>
            <h2 className="font-display text-xl">New batch</h2>
            <Field label="Batch code">
              <TextInput value={code} onChange={(event) => setCode(event.target.value)} placeholder="MEG-BATCH-JAN-01" required />
            </Field>
            <Field label="Vessel">
              <SelectInput value={vesselCode} onChange={(event) => setVesselCode(event.target.value)}>
                {desk?.vessels.map((vessel) => (
                  <option key={vessel.id} value={vessel.code}>
                    {vessel.vessel}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Manifest note">
              <TextInput value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Field>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving" : `Group ${picked.length} booking${picked.length === 1 ? "" : "s"}`}
            </Button>
          </form>
          <section className="space-y-3">
            <h2 className="font-display text-xl">Batches</h2>
            {desk?.batches.map((batch) => (
              <article key={batch.id} className="rounded-xl border border-line bg-card p-4">
                <p className="font-mono text-sm text-sea">{batch.code}</p>
                <p className="text-sm">
                  {batch.vesselCode} · {batch.status}
                </p>
                <p className="text-sm text-muted">{batch.notes}</p>
                <ul className="mt-2 text-sm">
                  {batch.bookings.map((booking) => (
                    <li key={booking.id}>
                      <Link to="/ops/jobs/$id" params={{ id: String(booking.id) }} className="text-sea">
                        {booking.reference}
                      </Link>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        </div>
      </div>
    </Page>
  );
}
