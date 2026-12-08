import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { createFarmRequest, decideFarmQuote, getCatalog, listFarmMine } from "@/lib/meg/api";
import { formatNgn, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import type { Catalog, FarmRequest } from "@/lib/meg/types";
import { Badge, Button, Empty, ErrorNote, Field, Page, SelectInput, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/app/farms")({
  head: () => ({ meta: [{ title: "MEG Farms · MEG Freight" }] }),
  component: Farms,
});

function Farms() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [rows, setRows] = useState<FarmRequest[]>([]);
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("Grains");
  const [quantity, setQuantity] = useState("");
  const [grade, setGrade] = useState("Export");
  const [packaging, setPackaging] = useState("25 kg bags");
  const [deliveryCountry, setDeliveryCountry] = useState("United States");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    listFarmMine()
      .then(setRows)
      .catch((reason) => setError(messageOf(reason)));
  }

  useEffect(() => {
    getCatalog()
      .then(setCatalog)
      .catch(() => setCatalog(null));
    load();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    createFarmRequest({ data: { productName, category, quantity, grade, packaging, deliveryCountry } })
      .then(() => {
        setProductName("");
        setQuantity("");
        load();
      })
      .catch((reason) => setError(messageOf(reason)))
      .finally(() => setBusy(false));
  }

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">MEG Farms</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Ask MEG to source agricultural produce, then ship it on the same account. A quote covers sourcing and freight. Prohibited goods are refused before a request is saved.
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <form className="space-y-3 rounded-xl border border-line bg-card p-4" onSubmit={submit}>
          <h2 className="font-display text-xl">New request</h2>
          {catalog?.farms.length ? (
            <Field label="Listed produce" hint="Or type a product that is not on the list.">
              <SelectInput
                value=""
                onChange={(event) => {
                  const found = catalog.farms.find((item) => item.name === event.target.value);
                  if (!found) return;
                  setProductName(found.name);
                  setCategory(found.category);
                }}
              >
                <option value="">Choose a listing</option>
                {catalog.farms.map((item) => (
                  <option key={item.id} value={item.name}>
                    {item.name} · {item.category}
                  </option>
                ))}
              </SelectInput>
            </Field>
          ) : null}
          <Field label="Product">
            <TextInput value={productName} onChange={(event) => setProductName(event.target.value)} required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              <TextInput value={category} onChange={(event) => setCategory(event.target.value)} />
            </Field>
            <Field label="Quantity">
              <TextInput value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="400 kg" required />
            </Field>
            <Field label="Grade">
              <TextInput value={grade} onChange={(event) => setGrade(event.target.value)} />
            </Field>
            <Field label="Packaging">
              <TextInput value={packaging} onChange={(event) => setPackaging(event.target.value)} />
            </Field>
          </div>
          <Field label="Delivery country">
            <TextInput value={deliveryCountry} onChange={(event) => setDeliveryCountry(event.target.value)} required />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" disabled={busy}>
            {busy ? "Sending" : "Request a quote"}
          </Button>
        </form>
        <div className="space-y-3">
          {rows.length === 0 ? <Empty title="No farm requests" body="A sourcing request stays on this MEG profile, next to your freight bookings." /> : null}
          {rows.map((row) => (
            <article key={row.id} className="rounded-xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-2xl">{row.productName}</h3>
                <Badge tone={toneFor(row.status)}>{statusLabel(row.status)}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {row.quantity} · {row.grade || "No grade"} · {row.packaging || "Packaging TBC"} · {row.deliveryCountry}
              </p>
              <p className="mt-1 text-xs text-muted">{formatWhen(row.createdAt)}</p>
              {row.quoteNgn != null ? (
                <p className="mt-3 text-sm">
                  Quote {formatNgn(row.quoteNgn)}
                  {row.quoteNote ? ` · ${row.quoteNote}` : ""}
                </p>
              ) : null}
              {row.supplierName ? <p className="text-sm text-muted">Supplier {row.supplierName}</p> : null}
              {row.eligibilityNote ? <p className="text-sm text-muted">{row.eligibilityNote}</p> : null}
              {row.status === "quoted" ? (
                <div className="mt-3 flex gap-2">
                  <Button
                    onClick={() =>
                      decideFarmQuote({ data: { id: row.id, accept: true } })
                        .then(load)
                        .catch((reason) => setError(messageOf(reason)))
                    }
                  >
                    Approve quote
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      decideFarmQuote({ data: { id: row.id, accept: false } })
                        .then(load)
                        .catch((reason) => setError(messageOf(reason)))
                    }
                  >
                    Decline
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </Page>
  );
}
