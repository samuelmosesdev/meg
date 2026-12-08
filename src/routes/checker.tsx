import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { checkItem } from "@/lib/meg/api";
import { messageOf, statusLabel } from "@/lib/meg/format";
import type { CheckResult } from "@/lib/meg/types";
import { SiteFooter, SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Page, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/checker")({
  head: () => ({ meta: [{ title: "Item checker · MEG Freight" }] }),
  component: CheckerPage,
});

const samples = ["Ankara dresses", "Dried stockfish", "Laptop", "Firearm", "Shea butter", "Books"];

function CheckerPage() {
  const { me } = useMe();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function run(value: string) {
    setQuery(value);
    setBusy(true);
    setError("");
    checkItem({ data: { query: value } })
      .then(setResult)
      .catch((reason) => setError(messageOf(reason)))
      .finally(() => setBusy(false));
  }

  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <Page className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight">Item checker</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Allowed, restricted, prohibited, or unknown. Restricted and unknown goods can be booked, but they wait for a compliance decision before a box number exists. This is not a legal guarantee of carriage or customs clearance.
        </p>
        <form
          className="mt-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            run(query);
          }}
        >
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Describe one item" />
          <Button type="submit" disabled={busy} className="sm:w-32">
            {busy ? "Checking" : "Check"}
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {samples.map((sample) => (
            <button key={sample} type="button" className="rounded-md bg-card-2 px-3 py-2 text-sm" onClick={() => run(sample)}>
              {sample}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        {result ? (
          <article className="mt-4 rounded-xl border border-line bg-card p-4">
            <Badge tone={toneFor(result.classification)}>{statusLabel(result.classification)}</Badge>
            <h2 className="mt-3 font-display text-2xl">{result.query}</h2>
            {result.matchedKeyword ? <p className="mt-1 text-xs text-muted">Matched rule: {result.matchedKeyword}</p> : null}
            <p className="mt-3 text-sm text-ink">{result.reason}</p>
            <p className="mt-2 text-sm text-ink-soft">{result.nextAction}</p>
          </article>
        ) : null}
      </Page>
      <SiteFooter />
    </div>
  );
}
