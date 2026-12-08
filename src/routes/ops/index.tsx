import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { adminBoard, opsOverview } from "@/lib/meg/api";
import { formatKg, formatNgn, messageOf, statusLabel } from "@/lib/meg/format";
import type { ShipmentSummary } from "@/lib/meg/types";
import { Badge, Button, Empty, ErrorNote, Field, Page, SelectInput, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/")({
  head: () => ({ meta: [{ title: "Operations · MEG Freight" }] }),
  component: Queue,
});

type Counts = { intake: number; compliance: number; finance: number; transit: number };

function Queue() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [openCases, setOpenCases] = useState(0);
  const [weightKg, setWeightKg] = useState(0);
  const [packages, setPackages] = useState(0);
  const [rows, setRows] = useState<ShipmentSummary[] | null>(null);
  const [mode, setMode] = useState("");
  const [status, setStatus] = useState("");
  const [country, setCountry] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  function load(next = { mode, status, country, query }) {
    setError("");
    opsOverview()
      .then((overview) => {
        setCounts(overview.counts);
        setOpenCases(overview.openCases);
      })
      .catch((reason) => setError(messageOf(reason)));
    adminBoard({ data: next })
      .then((board) => {
        setRows(board.items);
        setWeightKg(board.weightKg);
        setPackages(board.packages);
      })
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    load({ mode: "", status: "", country: "", query: "" });
    // initial queue only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exportCsv() {
    if (!rows?.length) return;
    const header = ["reference", "customer", "mode", "status", "payment", "compliance", "weight_kg", "charge_ngn", "boxes"];
    const body = rows.map((row) =>
      [
        row.reference ?? "",
        row.customerName ?? "",
        row.mode,
        row.status,
        row.paymentStatus,
        row.complianceStatus,
        row.verifiedWeightKg ?? "",
        row.chargeNgn ?? "",
        row.boxIds.join(" "),
      ]
        .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...body].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "meg-shipments.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl tracking-tight">Operations</h1>
          <p className="mt-1 text-sm text-muted">Search a booking by reference, name, phone, or box number. Open it to inspect, weigh, and release.</p>
        </div>
        <Button variant="secondary" onClick={exportCsv} disabled={!rows?.length}>
          Export CSV
        </Button>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Waiting at intake" value={counts?.intake} />
        <Stat label="Compliance holds" value={counts?.compliance} />
        <Stat label="Unpaid or pending" value={counts?.finance} />
        <Stat label="In the network" value={counts?.transit} />
      </div>
      <p className="mt-3 text-sm text-muted">
        Verified weight on this view {formatKg(weightKg)} · {packages} box numbers · {openCases} open support cases
      </p>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-5"
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <Field label="Service">
          <SelectInput value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="">All</option>
            <option value="air">Air</option>
            <option value="sea">Sea</option>
            <option value="worldwide">Worldwide</option>
          </SelectInput>
        </Field>
        <Field label="Status">
          <SelectInput value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All</option>
            {["booked", "quote_requested", "weighed", "accepted", "in_transit", "clearance", "out_for_delivery", "delivered", "rejected", "exception"].map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Destination">
          <TextInput value={country} onChange={(event) => setCountry(event.target.value)} placeholder="United States" />
        </Field>
        <Field label="Search">
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="MEG-AIR or name" />
        </Field>
        <div className="flex items-end">
          <Button type="submit" className="w-full">
            Filter
          </Button>
        </div>
      </form>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-4 space-y-3">
        {rows && rows.length === 0 ? <Empty title="Nothing matches" body="Book a shipment as a customer, or clear the filters." /> : null}
        {rows?.map((row) => (
          <Link key={row.id} to="/ops/jobs/$id" params={{ id: String(row.id) }} className="block rounded-xl border border-line bg-card p-4 hover:border-sea">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-sea">{row.reference ?? "No reference"}</span>
              <Badge tone={toneFor(row.status)}>{statusLabel(row.status)}</Badge>
              <Badge tone={toneFor(row.paymentStatus)}>{statusLabel(row.paymentStatus)}</Badge>
              <Badge tone={toneFor(row.complianceStatus)}>{statusLabel(row.complianceStatus)}</Badge>
            </div>
            <p className="mt-2 font-medium text-ink">
              {row.customerName} · {row.senderCity || "Lagos"} → {row.recipientCity || row.destinationCountry}
            </p>
            <p className="text-sm text-muted">
              {row.mode} · {formatKg(row.verifiedWeightKg)} · {formatNgn(row.chargeNgn ?? row.quoteNgn)}
              {row.boxIds.length ? ` · ${row.boxIds.join(", ")}` : ""}
            </p>
          </Link>
        ))}
      </div>
    </Page>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl">{value ?? "—"}</p>
    </div>
  );
}
