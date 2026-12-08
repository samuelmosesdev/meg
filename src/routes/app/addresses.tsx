import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { deleteAddress, listAddresses, saveAddress } from "@/lib/meg/api";
import { messageOf } from "@/lib/meg/format";
import type { AddressRow } from "@/lib/meg/types";
import { Button, Empty, ErrorNote, Field, Page, SelectInput, TextInput } from "@/components/meg/ui";

export const Route = createFileRoute("/app/addresses")({
  head: () => ({ meta: [{ title: "Addresses · MEG Freight" }] }),
  component: AddressesPage,
});

const blank = {
  id: null as number | null,
  label: "",
  kind: "sender" as "sender" | "recipient",
  name: "",
  phone: "",
  line1: "",
  city: "",
  state: "",
  postal: "",
  country: "Nigeria",
};

function AddressesPage() {
  const [rows, setRows] = useState<AddressRow[]>([]);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    listAddresses().then(setRows).catch((reason) => setError(messageOf(reason)));
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">Addresses</h1>
      <p className="mt-1 text-sm text-muted">Save senders in Nigeria and recipients abroad. A recipient does not need an MEG account.</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form
          className="space-y-3 rounded-xl border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            saveAddress({ data: form })
              .then(() => {
                setForm(blank);
                load();
              })
              .catch((reason) => setError(messageOf(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <Field label="Label">
            <TextInput value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} placeholder="Home Lagos" />
          </Field>
          <Field label="Kind">
            <SelectInput value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as "sender" | "recipient", country: event.target.value === "sender" ? "Nigeria" : "United States" })}>
              <option value="sender">Sender</option>
              <option value="recipient">Recipient</option>
            </SelectInput>
          </Field>
          <Field label="Name">
            <TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Phone">
            <TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </Field>
          <Field label="Street">
            <TextInput value={form.line1} onChange={(event) => setForm({ ...form, line1: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City">
              <TextInput value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
            </Field>
            <Field label="State">
              <TextInput value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} />
            </Field>
          </div>
          <Field label="Country">
            <TextInput value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving" : form.id ? "Update address" : "Save address"}
          </Button>
        </form>
        <div className="space-y-3">
          {rows.length === 0 ? <Empty title="No saved addresses" body="Add the places you ship from and to." /> : null}
          {rows.map((row) => (
            <article key={row.id} className="rounded-xl border border-line bg-card p-4 text-sm">
              <p className="font-medium">
                {row.label} · {row.kind}
              </p>
              <p className="mt-1 text-ink-soft">
                {row.name}, {row.line1}, {row.city}, {row.state}, {row.country}
              </p>
              <p className="text-muted">{row.phone}</p>
              <div className="mt-3 flex gap-2">
                <Button type="button" variant="secondary" onClick={() => setForm(row)}>
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => deleteAddress({ data: { id: row.id } }).then(load).catch((reason) => setError(messageOf(reason)))}
                >
                  Remove
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </Page>
  );
}
