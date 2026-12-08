import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { trackShipment } from "@/lib/meg/api";
import { formatKg, formatWhen, messageOf, statusLabel } from "@/lib/meg/format";
import type { PublicTrack } from "@/lib/meg/types";
import { SiteFooter, SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Page, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/track")({
  head: () => ({ meta: [{ title: "Track · MEG Freight" }] }),
  component: TrackPage,
});

function TrackPage() {
  const { me } = useMe();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<PublicTrack | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <Page className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight">Track</h1>
        <p className="mt-2 text-sm text-muted">
          Use a booking reference or box number. This public view shows status and city only — not street addresses or phone numbers.
        </p>
        <form
          className="mt-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            trackShipment({ data: { query } })
              .then(setResult)
              .catch((reason) => setError(messageOf(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="MEG-AIR-2026-000001" />
          <Button type="submit" disabled={busy} className="sm:w-32">
            {busy ? "Looking" : "Track"}
          </Button>
        </form>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        {result && !result.found ? <p className="mt-6 text-sm text-muted">No shipment matches that reference.</p> : null}
        {result?.found ? (
          <article className="mt-6 rounded-xl border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-sm text-sea">{result.reference}</p>
              <Badge tone={toneFor(result.status || "")}>{statusLabel(result.status || "")}</Badge>
            </div>
            <p className="mt-3 font-display text-2xl">
              {result.mode === "air" ? "Air" : result.mode === "sea" ? "Sea" : "Worldwide"} · {result.destinationCity}, {result.destinationCountry}
            </p>
            <p className="mt-1 text-sm text-muted">{result.payment}</p>
            {result.boxes?.length ? (
              <ul className="mt-4 space-y-1 text-sm">
                {result.boxes.map((box) => (
                  <li key={box.boxId} className="font-mono">
                    {box.boxId} · {formatKg(box.weightKg)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted">No box number yet. It is issued after weight, compliance, and payment.</p>
            )}
            <ol className="mt-6 space-y-4 border-l border-line pl-4">
              {result.events?.map((event) => (
                <li key={event.id}>
                  <p className="text-sm font-medium">{event.label}</p>
                  <p className="text-xs text-muted">
                    {event.location} · {formatWhen(event.createdAt)}
                  </p>
                  {event.note ? <p className="text-sm text-ink-soft">{event.note}</p> : null}
                </li>
              ))}
            </ol>
            {result.delivered ? <p className="mt-4 text-sm text-ok">Delivery is recorded. The receiver’s name stays on the customer account.</p> : null}
          </article>
        ) : null}
      </Page>
      <SiteFooter />
    </div>
  );
}
