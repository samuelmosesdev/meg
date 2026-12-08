import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { financeDesk, verifyPayment } from "@/lib/meg/api";
import { formatNgn, formatWhen, messageOf } from "@/lib/meg/format";
import { Button, Empty, ErrorNote, Page } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/finance")({
  head: () => ({ meta: [{ title: "Finance · MEG Freight" }] }),
  component: FinanceDesk,
});

type Pending = {
  bookingId: number;
  reference: string | null;
  amountNgn: number;
  method: string;
  payRef: string;
  customer: string;
  createdAt: string;
};

type Unpaid = { id: number; reference: string | null; amountNgn: number; customer: string };

function FinanceDesk() {
  const [pending, setPending] = useState<Pending[]>([]);
  const [unpaid, setUnpaid] = useState<Unpaid[]>([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  function load() {
    financeDesk()
      .then((desk) => {
        setPending(desk.pending);
        setUnpaid(desk.unpaid);
        setTodayTotal(desk.todayTotal);
        setTodayCount(desk.todayCount);
      })
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    load();
  }, []);

  function decide(id: number, approve: boolean, reference: string) {
    setBusy(id);
    setError("");
    verifyPayment({ data: { id, approve, reference, note: approve ? "Matched on the finance desk." : "Could not match the credit." } })
      .then(load)
      .catch((reason) => setError(messageOf(reason)))
      .finally(() => setBusy(null));
  }

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">Finance</h1>
      <p className="mt-1 text-sm text-muted">
        Confirmed today {formatNgn(todayTotal)} across {todayCount} payments. Box numbers stay unissued until a payment is confirmed.
      </p>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-display text-xl">Waiting to match</h2>
          {pending.length === 0 ? <Empty title="No payments waiting" body="Customers submit a transfer reference after the charge is confirmed." /> : null}
          {pending.map((row) => (
            <article key={`${row.bookingId}-${row.payRef}`} className="rounded-xl border border-line bg-card p-4">
              <p className="font-mono text-sm text-sea">{row.reference}</p>
              <p className="mt-1 font-medium">
                {row.customer} · {formatNgn(row.amountNgn)}
              </p>
              <p className="text-sm text-muted">
                {row.method} · {row.payRef} · {formatWhen(row.createdAt)}
              </p>
              <div className="mt-3 flex gap-2">
                <Button disabled={busy === row.bookingId} onClick={() => decide(row.bookingId, true, row.payRef)}>
                  Confirm
                </Button>
                <Button variant="secondary" disabled={busy === row.bookingId} onClick={() => decide(row.bookingId, false, row.payRef)}>
                  Fail
                </Button>
                <Link to="/ops/jobs/$id" params={{ id: String(row.bookingId) }} className="inline-flex h-11 items-center px-2 text-sm text-sea">
                  Open
                </Link>
              </div>
            </article>
          ))}
        </section>
        <section className="space-y-3">
          <h2 className="font-display text-xl">Issued, not paid</h2>
          {unpaid.length === 0 ? <Empty title="No open invoices" body="Invoices appear after intake records a verified weight." /> : null}
          {unpaid.map((row) => (
            <Link key={row.id} to="/ops/jobs/$id" params={{ id: String(row.id) }} className="block rounded-xl border border-line bg-card p-4 hover:border-sea">
              <p className="font-mono text-sm text-sea">{row.reference}</p>
              <p className="mt-1">
                {row.customer} · {formatNgn(row.amountNgn)}
              </p>
            </Link>
          ))}
        </section>
      </div>
    </Page>
  );
}
