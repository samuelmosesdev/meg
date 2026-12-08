import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { farmQueue, updateFarm } from "@/lib/meg/api";
import { formatNgn, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import type { FarmRequest } from "@/lib/meg/types";
import { Badge, Button, Empty, ErrorNote, Page, SelectInput, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/farms")({
  head: () => ({ meta: [{ title: "Farm procurement · MEG Freight" }] }),
  component: FarmOps,
});

const STATUSES = ["requested", "quoted", "sourcing", "quality_check", "packed", "eligibility_check", "blocked", "closed"];

function FarmOps() {
  const [rows, setRows] = useState<FarmRequest[]>([]);
  const [error, setError] = useState("");

  function load() {
    farmQueue()
      .then(setRows)
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">Farm procurement</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">Assign a supplier, issue a sourcing-and-shipping quote, and record export eligibility before the goods move.</p>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-6 space-y-3">
        {rows.length === 0 ? <Empty title="No requests" body="Customer requests from MEG Farms land here." /> : null}
        {rows.map((row) => (
          <FarmCard key={row.id} row={row} onSaved={load} onError={(message) => setError(message)} />
        ))}
      </div>
    </Page>
  );
}

function FarmCard({ row, onSaved, onError }: { row: FarmRequest; onSaved: () => void; onError: (message: string) => void }) {
  const [status, setStatus] = useState(row.status === "approved" || row.status === "declined" ? row.status : row.status);
  const [quoteNgn, setQuoteNgn] = useState(row.quoteNgn == null ? "" : String(row.quoteNgn));
  const [quoteNote, setQuoteNote] = useState(row.quoteNote);
  const [supplierName, setSupplierName] = useState(row.supplierName);
  const [eligibilityNote, setEligibilityNote] = useState(row.eligibilityNote);
  const [busy, setBusy] = useState(false);
  const editable = STATUSES.includes(status) ? status : "quoted";

  return (
    <article className="rounded-xl border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl">{row.productName}</h2>
        <Badge tone={toneFor(row.status)}>{statusLabel(row.status)}</Badge>
      </div>
      <p className="text-sm text-muted">
        {row.customerName} · {row.quantity} · {row.grade} · {row.packaging} · {row.deliveryCountry} · {formatWhen(row.createdAt)}
      </p>
      {STATUSES.includes(row.status) ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <SelectInput value={editable} onChange={(event) => setStatus(event.target.value)}>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </SelectInput>
          <TextInput value={supplierName} onChange={(event) => setSupplierName(event.target.value)} placeholder="Supplier" />
          <TextInput inputMode="numeric" value={quoteNgn} onChange={(event) => setQuoteNgn(event.target.value)} placeholder="Quote NGN" />
          <TextInput value={quoteNote} onChange={(event) => setQuoteNote(event.target.value)} placeholder="What the quote includes" />
          <TextInput className="sm:col-span-2" value={eligibilityNote} onChange={(event) => setEligibilityNote(event.target.value)} placeholder="Export / import eligibility note" />
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              updateFarm({
                data: {
                  id: row.id,
                  status,
                  quoteNgn: quoteNgn === "" ? null : Number(quoteNgn),
                  quoteNote,
                  supplierName,
                  eligibilityNote,
                },
              })
                .then(onSaved)
                .catch((reason) => onError(messageOf(reason)))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Saving" : "Save"}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-sm">
          Customer {statusLabel(row.status)} {row.quoteNgn != null ? formatNgn(row.quoteNgn) : ""}.
        </p>
      )}
    </article>
  );
}
