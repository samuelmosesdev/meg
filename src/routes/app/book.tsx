import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getCatalog, getShipment, listAddresses, saveShipment } from "@/lib/meg/api";
import { formatNgn, messageOf, statusLabel } from "@/lib/meg/format";
import type { AddressRow, Catalog, Mode, Party, SaveShipmentInput, ServiceLevel } from "@/lib/meg/types";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Field, Page, SelectInput, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/app/book")({
  head: () => ({ meta: [{ title: "New booking · MEG Freight" }] }),
  validateSearch: (search: Record<string, unknown>): { draft?: number } => ({
    draft: typeof search.draft === "string" || typeof search.draft === "number" ? Number(search.draft) : undefined,
  }),
  component: BookPage,
});

const emptyParty = (country: string): Party => ({
  name: "",
  phone: "",
  line1: "",
  city: "",
  state: "",
  postal: "",
  country,
});

type ItemDraft = { description: string; quantity: string; declaredValueNgn: string; purpose: string };

function BookPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { me } = useMe();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<Mode>("air");
  const [service, setService] = useState<ServiceLevel>("door_to_door");
  const [purpose, setPurpose] = useState("Personal effects");
  const [destination, setDestination] = useState("United States");
  const [sender, setSender] = useState<Party>(emptyParty("Nigeria"));
  const [recipient, setRecipient] = useState<Party>(emptyParty("United States"));
  const [items, setItems] = useState<ItemDraft[]>([{ description: "", quantity: "1", declaredValueNgn: "", purpose: "" }]);
  const [pieces, setPieces] = useState("");
  const [weight, setWeight] = useState("");
  const [cbm, setCbm] = useState("");
  const [checks, setChecks] = useState<{ classification: string; reason: string }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftId, setDraftId] = useState<number | undefined>(search.draft && Number.isFinite(search.draft) ? search.draft : undefined);

  useEffect(() => {
    getCatalog().then(setCatalog).catch((reason) => setError(messageOf(reason)));
    listAddresses().then(setAddresses).catch(() => setAddresses([]));
  }, []);

  useEffect(() => {
    if (!draftId) return;
    getShipment({ data: { id: draftId } })
      .then((shipment) => {
        setMode(shipment.mode);
        setService(shipment.service);
        setPurpose(shipment.purpose);
        setDestination(shipment.destinationCountry);
        setSender(shipment.sender);
        setRecipient(shipment.recipient);
        setItems(
          shipment.items.map((item) => ({
            description: item.description,
            quantity: String(item.quantity),
            declaredValueNgn: String(item.declaredValueNgn),
            purpose: item.purpose,
          })),
        );
        setWeight(shipment.estimatedWeightKg ? String(shipment.estimatedWeightKg) : "");
        setCbm(shipment.estimatedCbm ? String(shipment.estimatedCbm) : "");
        setPieces(shipment.estimatedPieces ? String(shipment.estimatedPieces) : "");
      })
      .catch((reason) => setError(messageOf(reason)));
  }, [draftId]);

  function payload(submit: boolean): SaveShipmentInput {
    return {
      id: draftId,
      mode,
      service,
      purpose,
      destinationCountry: mode === "air" ? "United States" : destination,
      sender: { ...sender, country: sender.country || "Nigeria" },
      recipient: { ...recipient, country: mode === "air" ? "United States" : recipient.country || destination },
      items: items
        .filter((item) => item.description.trim())
        .map((item) => ({
          description: item.description,
          quantity: Number(item.quantity) || 0,
          declaredValueNgn: Number(item.declaredValueNgn) || 0,
          purpose: item.purpose || purpose,
        })),
      estimatedPieces: pieces ? Number(pieces) : null,
      estimatedWeightKg: weight ? Number(weight) : null,
      estimatedCbm: cbm ? Number(cbm) : null,
      submit,
    };
  }

  async function persist(submit: boolean) {
    setBusy(true);
    setError("");
    try {
      const saved = await saveShipment({ data: payload(submit) });
      if (!submit) {
        setDraftId(saved.id);
        setError("");
        return saved.id;
      }
      await navigate({ to: "/app/shipments/$id", params: { id: String(saved.id) } });
      return saved.id;
    } catch (reason) {
      setError(messageOf(reason));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const countryOptions = catalog?.countries ?? [];
  const docs = countryOptions.find((country) => country.name === (mode === "air" ? "United States" : destination));

  return (
    <Page className="max-w-3xl">
      <p className="text-sm text-muted">Step {step + 1} of 4</p>
      <h1 className="font-display text-4xl tracking-tight">New booking</h1>
      {me && !me.contactConfirmed ? (
        <p className="mt-3 text-sm text-warn">You can draft this now. Submitting needs a confirmed phone on your account.</p>
      ) : null}
      <div className="mt-6 space-y-4">
        {step === 0 ? (
          <div className="space-y-4 rounded-xl border border-line bg-card p-4">
            <Field label="Service">
              <SelectInput
                value={mode}
                onChange={(event) => {
                  const next = event.target.value as Mode;
                  setMode(next);
                  if (next === "air") {
                    setDestination("United States");
                    setRecipient((party) => ({ ...party, country: "United States" }));
                  }
                }}
              >
                <option value="air">Air freight — Nigeria to the United States</option>
                <option value="sea">Sea freight — January 2027 windows</option>
                <option value="worldwide">Worldwide — quote, then a carrier number</option>
              </SelectInput>
            </Field>
            <Field label="Delivery">
              <SelectInput value={service} onChange={(event) => setService(event.target.value as ServiceLevel)}>
                <option value="door_to_door">Door to door — US doorstep is in the agreed fare</option>
                <option value="warehouse">Warehouse — collection, doorstep not included</option>
              </SelectInput>
            </Field>
            {mode !== "air" ? (
              <Field label="Destination country">
                <SelectInput
                  value={destination}
                  onChange={(event) => {
                    setDestination(event.target.value);
                    setRecipient((party) => ({ ...party, country: event.target.value }));
                  }}
                >
                  {countryOptions
                    .filter((country) => (mode === "sea" ? country.airFromNg : country.worldwide))
                    .map((country) => (
                      <option key={country.code}>{country.name}</option>
                    ))}
                </SelectInput>
              </Field>
            ) : null}
            <Field label="Purpose">
              <TextInput value={purpose} onChange={(event) => setPurpose(event.target.value)} />
            </Field>
            {mode !== "air" ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Estimated pieces">
                  <TextInput inputMode="numeric" value={pieces} onChange={(event) => setPieces(event.target.value)} />
                </Field>
                <Field label="Estimated kg">
                  <TextInput inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
                </Field>
                <Field label="Estimated cbm" hint={mode === "sea" ? "Required for sea" : "Optional"}>
                  <TextInput inputMode="decimal" value={cbm} onChange={(event) => setCbm(event.target.value)} />
                </Field>
              </div>
            ) : (
              <Field label="Estimated weight, kg" hint="Optional. The invoice uses the scale.">
                <TextInput inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
              </Field>
            )}
            {docs ? <p className="text-sm text-ink-soft">{docs.docsNote}</p> : null}
            {catalog?.vessels && mode === "sea" ? (
              <p className="text-sm text-muted">Next cutoff {catalog.vessels[0]?.cutoff} on {catalog.vessels[0]?.vessel}.</p>
            ) : null}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-3">
            {items.map((item, index) => (
              <div key={index} className="grid gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-2">
                <Field label="Description">
                  <TextInput
                    value={item.description}
                    placeholder="Ankara dresses"
                    onChange={(event) => {
                      const next = [...items];
                      next[index] = { ...item, description: event.target.value };
                      setItems(next);
                    }}
                  />
                </Field>
                <Field label="Quantity">
                  <TextInput
                    inputMode="numeric"
                    value={item.quantity}
                    onChange={(event) => {
                      const next = [...items];
                      next[index] = { ...item, quantity: event.target.value };
                      setItems(next);
                    }}
                  />
                </Field>
                <Field label="Declared value, NGN">
                  <TextInput
                    inputMode="numeric"
                    value={item.declaredValueNgn}
                    onChange={(event) => {
                      const next = [...items];
                      next[index] = { ...item, declaredValueNgn: event.target.value };
                      setItems(next);
                    }}
                  />
                </Field>
                <Field label="Purpose for this line">
                  <TextInput
                    value={item.purpose}
                    onChange={(event) => {
                      const next = [...items];
                      next[index] = { ...item, purpose: event.target.value };
                      setItems(next);
                    }}
                  />
                </Field>
                {checks[index] ? (
                  <div className="sm:col-span-2">
                    <Badge tone={toneFor(checks[index].classification)}>{statusLabel(checks[index].classification)}</Badge>
                    <p className="mt-1 text-sm text-muted">{checks[index].reason}</p>
                  </div>
                ) : null}
              </div>
            ))}
            <Button type="button" variant="secondary" onClick={() => setItems([...items, { description: "", quantity: "1", declaredValueNgn: "", purpose: "" }])}>
              Add item
            </Button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <PartyForm title="Sender in Nigeria" party={sender} setParty={setSender} addresses={addresses.filter((row) => row.kind === "sender")} />
            <PartyForm title="Recipient" party={recipient} setParty={setRecipient} addresses={addresses.filter((row) => row.kind === "recipient")} lockCountry={mode === "air" ? "United States" : destination} />
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-3 rounded-xl border border-line bg-card p-4 text-sm">
            <p className="font-medium">
              {mode} · {service === "door_to_door" ? "Door to door" : "Warehouse"} · {mode === "air" ? "United States" : destination}
            </p>
            <p>
              {sender.name}, {sender.city} → {recipient.name}, {recipient.city}
            </p>
            <ul className="space-y-1">
              {payload(false).items.map((item) => (
                <li key={item.description}>
                  {item.quantity} × {item.description} · {formatNgn(item.declaredValueNgn)}
                </li>
              ))}
            </ul>
            <p className="text-muted">
              {service === "door_to_door"
                ? "Doorstep delivery is included in the agreed fare. Duties and taxes are not."
                : "This service ends at the warehouse. Doorstep delivery is not included."}
            </p>
            <p className="text-muted">You receive one booking reference when you submit. Drop-off instructions follow on the shipment page.</p>
          </div>
        ) : null}
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          {step > 0 ? (
            <Button type="button" variant="secondary" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button
              type="button"
              onClick={async () => {
                if (step === 1) {
                  const id = await persist(false);
                  if (!id && error) return;
                  const shipment = id ? await getShipment({ data: { id } }).catch(() => null) : null;
                  if (shipment) {
                    setChecks(shipment.items.map((item) => ({ classification: item.classification, reason: item.classificationReason })));
                    if (shipment.items.some((item) => item.classification === "prohibited")) {
                      setError("A prohibited item is on the list. Remove it before you continue.");
                      return;
                    }
                  }
                }
                setStep(step + 1);
              }}
            >
              Continue
            </Button>
          ) : (
            <Button type="button" disabled={busy} onClick={() => persist(true)}>
              {busy ? "Submitting" : "Submit booking"}
            </Button>
          )}
          <Button type="button" variant="ghost" disabled={busy} onClick={() => persist(false).then((id) => id && setError("Draft saved."))}>
            Save draft
          </Button>
        </div>
      </div>
    </Page>
  );
}

function PartyForm({
  title,
  party,
  setParty,
  addresses,
  lockCountry,
}: {
  title: string;
  party: Party;
  setParty: (party: Party) => void;
  addresses: AddressRow[];
  lockCountry?: string;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-xl">{title}</h2>
      {addresses.length ? (
        <SelectInput
          value=""
          onChange={(event) => {
            const found = addresses.find((row) => String(row.id) === event.target.value);
            if (found) setParty({ ...found, country: lockCountry || found.country });
          }}
        >
          <option value="">Use a saved address</option>
          {addresses.map((row) => (
            <option key={row.id} value={row.id}>
              {row.label}
            </option>
          ))}
        </SelectInput>
      ) : null}
      <Field label="Name">
        <TextInput value={party.name} onChange={(event) => setParty({ ...party, name: event.target.value })} />
      </Field>
      <Field label="Phone">
        <TextInput value={party.phone} onChange={(event) => setParty({ ...party, phone: event.target.value })} />
      </Field>
      <Field label="Street">
        <TextInput value={party.line1} onChange={(event) => setParty({ ...party, line1: event.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="City">
          <TextInput value={party.city} onChange={(event) => setParty({ ...party, city: event.target.value })} />
        </Field>
        <Field label="State">
          <TextInput value={party.state} onChange={(event) => setParty({ ...party, state: event.target.value })} />
        </Field>
      </div>
      <Field label="Postal code">
        <TextInput value={party.postal} onChange={(event) => setParty({ ...party, postal: event.target.value })} />
      </Field>
      <Field label="Country">
        <TextInput value={lockCountry || party.country} disabled={Boolean(lockCountry)} onChange={(event) => setParty({ ...party, country: event.target.value })} />
      </Field>
    </div>
  );
}
