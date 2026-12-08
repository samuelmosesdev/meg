import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  addTrackingEvent,
  attachCarrier,
  cargoLabel,
  decideCompliance,
  flagCase,
  opsGetJob,
  resolveCase,
  saveInspection,
  setQuote,
  verifyPayment,
} from "@/lib/meg/api";
import { formatKg, formatNgn, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import { TRACKING_EVENTS, type Shipment } from "@/lib/meg/types";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Field, Page, SelectInput, TextArea, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/jobs/$id")({
  head: () => ({ meta: [{ title: "Job · MEG Freight" }] }),
  component: JobPage,
});

type ItemEdit = { id: number; inspectionStatus: string; inspectionNotes: string };
type PieceEdit = { weightKg: string; lengthCm: string; widthCm: string; heightCm: string };

const blankPiece = (): PieceEdit => ({ weightKg: "", lengthCm: "", widthCm: "", heightCm: "" });

function JobPage() {
  const { id } = Route.useParams();
  const { me } = useMe();
  const [job, setJob] = useState<Shipment | null>(null);
  const [items, setItems] = useState<ItemEdit[]>([]);
  const [pieces, setPieces] = useState<PieceEdit[]>([blankPiece()]);
  const [undeclared, setUndeclared] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState<{ boxId: string; qr: string; weightKg: number; reference: string | null; city: string; country: string } | null>(null);

  function load() {
    opsGetJob({ data: { id: Number(id) } })
      .then((next) => {
        setJob(next);
        setItems(next.items.map((item) => ({ id: item.id, inspectionStatus: item.inspectionStatus, inspectionNotes: item.inspectionNotes })));
        setPieces(
          next.pieces.length
            ? next.pieces.map((piece) => ({
                weightKg: String(piece.weightKg),
                lengthCm: String(piece.lengthCm),
                widthCm: String(piece.widthCm),
                heightCm: String(piece.heightCm),
              }))
            : [blankPiece()],
        );
        setUndeclared(next.undeclaredNote ?? "");
      })
      .catch((reasonError) => setError(messageOf(reasonError)));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await task();
      setNote("Saved.");
      load();
    } catch (reasonError) {
      setError(messageOf(reasonError));
    } finally {
      setBusy(false);
    }
  }

  if (!job) {
    return (
      <Page>
        <ErrorNote>{error || "Opening the booking…"}</ErrorNote>
      </Page>
    );
  }

  const locked = job.pieces.some((piece) => piece.boxId);
  const caps = me?.caps;

  return (
    <Page>
      <Link to="/ops" className="text-sm text-sea">
        Back to the queue
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="font-mono text-lg text-sea">{job.reference ?? `Draft ${job.id}`}</h1>
        <Badge tone={toneFor(job.status)}>{statusLabel(job.status)}</Badge>
        <Badge tone={toneFor(job.paymentStatus)}>{statusLabel(job.paymentStatus)}</Badge>
        <Badge tone={toneFor(job.complianceStatus)}>{statusLabel(job.complianceStatus)}</Badge>
      </div>
      <p className="mt-2 font-display text-3xl">
        {job.customerName} · {job.sender.city} → {job.recipient.city || job.destinationCountry}
      </p>
      <p className="mt-1 text-sm text-muted">
        {job.mode} · {job.doorToDoor ? "Door to door included" : "Warehouse"} · charge {formatNgn(job.chargeNgn)} · verified {formatKg(job.verifiedWeightKg)}
      </p>
      {job.dutiesNote ? <p className="mt-2 max-w-2xl text-sm text-ink-soft">{job.dutiesNote}</p> : null}
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
        {note ? <p className="text-sm text-ok">{note}</p> : null}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="font-display text-xl">Declaration</h2>
          <p className="mt-1 text-xs text-muted">
            Sender {job.sender.name}, {job.sender.phone}, {job.sender.line1}, {job.sender.city}. Recipient {job.recipient.name}, {job.recipient.phone}, {job.recipient.line1}, {job.recipient.city} {job.recipient.state} {job.recipient.postal}.
          </p>
          <ul className="mt-3 space-y-3">
            {job.items.map((item) => {
              const edit = items.find((row) => row.id === item.id);
              return (
                <li key={item.id} className="rounded-lg border border-line p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{item.description}</p>
                    <Badge tone={toneFor(item.classification)}>{statusLabel(item.classification)}</Badge>
                  </div>
                  <p className="text-sm text-muted">
                    Qty {item.quantity} · {formatNgn(item.declaredValueNgn)} · {item.classificationReason}
                  </p>
                  <p className="text-xs text-muted">{item.nextAction}</p>
                  {caps?.intake && !locked ? (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <SelectInput
                        value={edit?.inspectionStatus ?? "declared"}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((row) => (row.id === item.id ? { ...row, inspectionStatus: event.target.value } : row)),
                          )
                        }
                      >
                        <option value="declared">Not checked</option>
                        <option value="matched">Matches declaration</option>
                        <option value="discrepancy">Discrepancy</option>
                        <option value="rejected">Rejected</option>
                      </SelectInput>
                      <TextInput
                        value={edit?.inspectionNotes ?? ""}
                        placeholder="Inspection note"
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((row) => (row.id === item.id ? { ...row, inspectionNotes: event.target.value } : row)),
                          )
                        }
                      />
                    </div>
                  ) : (
                    <p className="mt-1 text-sm">
                      {statusLabel(item.inspectionStatus)}
                      {item.inspectionNotes ? ` · ${item.inspectionNotes}` : ""}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="space-y-4">
          <div className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">Weight and boxes</h2>
            {job.pieces.some((piece) => piece.boxId) ? (
              <ul className="mt-3 space-y-2">
                {job.pieces.map((piece) => (
                  <li key={piece.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-mono">{piece.boxId ?? "Unassigned"}</span>
                    <span>
                      {formatKg(piece.weightKg)} · {piece.lengthCm}×{piece.widthCm}×{piece.heightCm} cm
                    </span>
                    {piece.boxId && caps?.ops ? (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          cargoLabel({ data: { boxId: piece.boxId! } })
                            .then(setLabel)
                            .catch((reasonError) => setError(messageOf(reasonError)))
                        }
                      >
                        Label
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {locked ? (
              <p className="mt-3 text-sm text-muted">Box numbers are issued. Weight is locked. Changes would need a new audit reason in a later release; this desk will not overwrite an assigned box.</p>
            ) : caps?.intake ? (
              <div className="mt-3 space-y-3">
                {pieces.map((piece, index) => (
                  <div key={index} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <TextInput inputMode="decimal" placeholder="kg" value={piece.weightKg} onChange={(event) => setPieces(updatePiece(index, "weightKg", event.target.value))} />
                    <TextInput inputMode="decimal" placeholder="L cm" value={piece.lengthCm} onChange={(event) => setPieces(updatePiece(index, "lengthCm", event.target.value))} />
                    <TextInput inputMode="decimal" placeholder="W cm" value={piece.widthCm} onChange={(event) => setPieces(updatePiece(index, "widthCm", event.target.value))} />
                    <TextInput inputMode="decimal" placeholder="H cm" value={piece.heightCm} onChange={(event) => setPieces(updatePiece(index, "heightCm", event.target.value))} />
                  </div>
                ))}
                <Button variant="ghost" type="button" onClick={() => setPieces((current) => [...current, blankPiece()])}>
                  Add a piece
                </Button>
                <Field label="Undeclared or rejected goods">
                  <TextArea value={undeclared} onChange={(event) => setUndeclared(event.target.value)} rows={2} />
                </Field>
                <Field label="Reason if you are changing a saved weight" hint="Required once a weight has already been stored.">
                  <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(() =>
                        saveInspection({
                          data: {
                            id: job.id,
                            undeclaredNote: undeclared,
                            reason,
                            signOff: false,
                            items,
                            pieces: pieces.map(numberPiece),
                          },
                        }),
                      )
                    }
                  >
                    Save inspection
                  </Button>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(() =>
                        saveInspection({
                          data: {
                            id: job.id,
                            undeclaredNote: undeclared,
                            reason,
                            signOff: true,
                            items,
                            pieces: pieces.map(numberPiece),
                          },
                        }),
                      )
                    }
                  >
                    Sign off weight
                  </Button>
                </div>
                <p className="text-xs text-muted">A box number is created only after this sign-off, a compliance clearance when required, and a finance-confirmed payment.</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">Intake staff record the scale reading.</p>
            )}
          </div>

          {caps?.compliance ? <Compliance jobId={job.id} busy={busy} run={run} /> : null}
          {caps?.finance ? <Finance job={job} busy={busy} run={run} /> : null}
          {caps?.quote && job.paymentStatus !== "verified" ? <Quote jobId={job.id} busy={busy} run={run} /> : null}
          {caps?.status ? <Transit job={job} busy={busy} run={run} /> : null}
          {caps?.support ? <Support job={job} busy={busy} run={run} /> : null}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-line bg-card p-4">
        <h2 className="font-display text-xl">History</h2>
        <ol className="mt-3 space-y-3">
          {job.events.map((event) => (
            <li key={event.id}>
              <p className="text-sm font-medium">
                {event.label} · {event.location}
              </p>
              <p className="text-sm text-ink-soft">{event.note}</p>
              <p className="text-xs text-muted">{formatWhen(event.createdAt)}</p>
            </li>
          ))}
        </ol>
      </section>

      {label ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-card p-6 text-center">
            <img src={label.qr} alt="" className="mx-auto size-48" />
            <p className="mt-3 font-mono text-lg">{label.boxId}</p>
            <p className="text-sm text-muted">
              {label.reference} · {formatKg(label.weightKg)} · {label.city}, {label.country}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button onClick={() => window.print()}>Print</Button>
              <Button variant="secondary" onClick={() => setLabel(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Page>
  );

  function updatePiece(index: number, key: keyof PieceEdit, value: string) {
    return (current: PieceEdit[]) => current.map((piece, pieceIndex) => (pieceIndex === index ? { ...piece, [key]: value } : piece));
  }
}

function numberPiece(piece: PieceEdit) {
  return {
    weightKg: Number(piece.weightKg) || 0,
    lengthCm: Number(piece.lengthCm) || 0,
    widthCm: Number(piece.widthCm) || 0,
    heightCm: Number(piece.heightCm) || 0,
  };
}

function Compliance({ jobId, busy, run }: { jobId: number; busy: boolean; run: (task: () => Promise<unknown>) => void }) {
  const [decision, setDecision] = useState("approved");
  const [notes, setNotes] = useState("");
  return (
    <form
      className="space-y-2 rounded-xl border border-line bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => decideCompliance({ data: { id: jobId, decision, notes } }));
      }}
    >
      <h2 className="font-display text-xl">Compliance</h2>
      <SelectInput value={decision} onChange={(event) => setDecision(event.target.value)}>
        <option value="approved">Clear for acceptance</option>
        <option value="hold">Keep on hold</option>
        <option value="rejected">Reject the shipment</option>
      </SelectInput>
      <TextArea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="Why this decision" required />
      <Button type="submit" disabled={busy}>
        Record decision
      </Button>
    </form>
  );
}

function Finance({ job, busy, run }: { job: Shipment; busy: boolean; run: (task: () => Promise<unknown>) => void }) {
  const [reference, setReference] = useState(job.payments.find((payment) => payment.status === "pending")?.reference ?? "");
  const [note, setNote] = useState("");
  const pending = job.payments.find((payment) => payment.status === "pending");
  return (
    <div className="space-y-2 rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-xl">Payment</h2>
      <p className="text-sm text-muted">
        Invoice {job.invoice?.number ?? "not issued"} · {formatNgn(job.invoice?.amountNgn ?? job.chargeNgn)} · {statusLabel(job.paymentStatus)}
      </p>
      {pending ? (
        <p className="text-sm">
          Waiting: {pending.method} · {pending.reference} · {formatNgn(pending.amountNgn)}
        </p>
      ) : (
        <p className="text-sm text-muted">No payment is waiting. The customer submits a transfer reference from their shipment page.</p>
      )}
      <TextInput value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank reference" />
      <TextInput value={note} onChange={(event) => setNote(event.target.value)} placeholder="Finance note" />
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => run(() => verifyPayment({ data: { id: job.id, approve: true, reference, note } }))}>
          Confirm payment
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => run(() => verifyPayment({ data: { id: job.id, approve: false, reference, note } }))}>
          Mark failed
        </Button>
      </div>
    </div>
  );
}

function Quote({ jobId, busy, run }: { jobId: number; busy: boolean; run: (task: () => Promise<unknown>) => void }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("Duties and taxes are excluded.");
  return (
    <form
      className="space-y-2 rounded-xl border border-line bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => setQuote({ data: { id: jobId, amount: Number(amount), note } }));
      }}
    >
      <h2 className="font-display text-xl">Manual quote</h2>
      <TextInput inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Amount in naira" required />
      <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
      <Button type="submit" disabled={busy}>
        Issue quote
      </Button>
    </form>
  );
}

function Transit({ job, busy, run }: { job: Shipment; busy: boolean; run: (task: () => Promise<unknown>) => void }) {
  const [eventId, setEventId] = useState("departed_los");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [carrierName, setCarrierName] = useState(job.carrierName || "DHL");
  const [carrierTracking, setCarrierTracking] = useState(job.carrierTracking || "");
  return (
    <div className="space-y-3 rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-xl">Movement</h2>
      <SelectInput value={eventId} onChange={(event) => setEventId(event.target.value)}>
        {TRACKING_EVENTS.map((event) => (
          <option key={event.id} value={event.id}>
            {event.label}
          </option>
        ))}
      </SelectInput>
      <TextInput value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location, if different" />
      <TextInput value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note" />
      {eventId === "delivered" ? (
        <TextInput value={receiverName} onChange={(event) => setReceiverName(event.target.value)} placeholder="Who received it" />
      ) : null}
      <Button disabled={busy} onClick={() => run(() => addTrackingEvent({ data: { id: job.id, eventId, location, note, receiverName } }))}>
        Update status
      </Button>
      <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
        <TextInput value={carrierName} onChange={(event) => setCarrierName(event.target.value)} placeholder="Carrier" />
        <TextInput value={carrierTracking} onChange={(event) => setCarrierTracking(event.target.value)} placeholder="Airway bill" />
      </div>
      <Button variant="secondary" disabled={busy} onClick={() => run(() => attachCarrier({ data: { id: job.id, carrierName, carrierTracking } }))}>
        Attach carrier number
      </Button>
    </div>
  );
}

function Support({ job, busy, run }: { job: Shipment; busy: boolean; run: (task: () => Promise<unknown>) => void }) {
  const [kind, setKind] = useState("delayed");
  const [note, setNote] = useState("");
  return (
    <div className="space-y-2 rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-xl">Exceptions</h2>
      {job.cases.map((item) => (
        <div key={item.id} className="flex items-start justify-between gap-2 text-sm">
          <p>
            <span className="font-medium">{item.kind}</span> · {item.note} · {statusLabel(item.status)}
          </p>
          {item.status === "open" ? (
            <Button variant="ghost" disabled={busy} onClick={() => run(() => resolveCase({ data: { id: item.id } }))}>
              Resolve
            </Button>
          ) : null}
        </div>
      ))}
      <SelectInput value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="delayed">Delayed</option>
        <option value="missing">Missing</option>
        <option value="damaged">Damaged</option>
      </SelectInput>
      <TextArea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="What happened" />
      <Button variant="secondary" disabled={busy} onClick={() => run(() => flagCase({ data: { id: job.id, kind, note } }))}>
        Open a case
      </Button>
    </div>
  );
}
