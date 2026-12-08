import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Plane, Ship, Search } from "lucide-react";
import { checkItem, getCatalog } from "@/lib/meg/api";
import { formatNgn, messageOf, statusLabel } from "@/lib/meg/format";
import type { Catalog, CheckResult } from "@/lib/meg/types";
import { SiteFooter, SiteHeader } from "@/components/meg/shell";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, TextInput, toneFor } from "@/components/meg/ui";
import { HeroScene, ItemMarquee, RouteMap } from "@/components/meg/landing-art";
import { CountUp, Reveal } from "@/components/meg/motion";

export const Route = createFileRoute("/")({
  loader: () => getCatalog(),
  component: Home,
});

function Home() {
  const catalog = Route.useLoaderData() as Catalog;
  const { me } = useMe();
  const air = catalog.rates.filter((rate) => rate.mode === "air" && rate.service === "door_to_door");
  return (
    <div className="min-h-screen bg-paper">
      <SiteHeader me={me} />
      <main>
        {catalog.notices[0] ? (
          <div className="border-b border-line bg-foam">
            <p className="mx-auto max-w-6xl px-4 py-3 text-sm text-sea-deep sm:px-6">
              <span className="font-medium">{catalog.notices[0].title}. </span>
              {catalog.notices[0].body}
            </p>
          </div>
        ) : null}
        <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.3fr_0.7fr] lg:py-16">
          <div className="rise">
            <p className="text-sm font-medium tracking-wide text-sea">Lagos to the United States</p>
            <h1 className="mt-3 max-w-xl font-display text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl">
              Declare it before you drop it off.
            </h1>
            <p className="mt-4 max-w-xl text-base text-ink-soft">
              MEG moves household cargo from Nigeria to a US doorstep. You list every item, intake weighs it in Isolo, and you pay the confirmed naira charge. A box number is issued only after weight, compliance, and payment.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link to="/app/book" className="inline-flex h-11 items-center justify-center rounded-md bg-sea px-4 text-sm font-medium text-card">
                Book air freight
              </Link>
              <Link to="/track" className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-card px-4 text-sm font-medium text-ink">
                Track a shipment
              </Link>
            </div>
            <dl className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                ["Doorstep", "Included on the agreed air fare"],
                ["Duties", "Excluded, always stated"],
                ["Box ID", "After acceptance, never reused"],
              ].map(([title, body]) => (
                <div key={title}>
                  <dt className="text-sm font-medium text-ink">{title}</dt>
                  <dd className="text-sm text-muted">{body}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Reveal delay={120}>
            <HeroScene airOpen={catalog.flags.airOpen} />
          </Reveal>
        </section>

        <section className="mx-auto grid max-w-6xl gap-3 px-4 sm:grid-cols-3 sm:px-6">
          <Service
            icon={<Plane className="size-5" />}
            title="Air freight"
            state={catalog.flags.airOpen ? "Open" : "Paused"}
            body="Nigeria to the United States. Declare, drop at Isolo, pay after weighing."
          />
          <Service
            icon={<Ship className="size-5" />}
            title="Sea freight"
            state="January 2027"
            body="Bulky cargo against published cutoffs. Priced per revenue ton."
          />
          <Service
            icon={<Search className="size-5" />}
            title="Worldwide"
            state="Quote"
            body="Other countries start as an MEG quote. A carrier number is attached by staff."
          />
        </section>

        <Reveal className="mx-auto mt-12 max-w-6xl px-4 sm:px-6">
          <ItemMarquee />
        </Reveal>

        <section className="mx-auto mt-12 grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <Reveal>
            <p className="text-sm font-medium tracking-wide text-sea">One route, fully visible</p>
            <h2 className="mt-2 font-display text-3xl font-medium leading-tight text-ink">
              From Lagos intake to Houston delivery
            </h2>
            <p className="mt-3 max-w-md text-base text-ink-soft">
              Follow declaration, weighing, compliance, payment, and the issued box ID in one accountable journey.
            </p>
            <dl className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-line bg-card p-3">
                <dt className="text-xs text-muted">Steps</dt>
                <dd className="mt-1 font-display text-2xl text-ink">
                  <CountUp value={4} />
                </dd>
              </div>
              <div className="rounded-lg border border-line bg-card p-3">
                <dt className="text-xs text-muted">Air bands</dt>
                <dd className="mt-1 font-display text-2xl text-ink">
                  <CountUp value={air.length} />
                </dd>
              </div>
              <div className="rounded-lg border border-line bg-card p-3">
                <dt className="text-xs text-muted">Intake sites</dt>
                <dd className="mt-1 font-display text-2xl text-ink">
                  <CountUp value={catalog.dropoffs.length} />
                </dd>
              </div>
            </dl>
          </Reveal>
          <Reveal delay={140} className="overflow-hidden rounded-[28px]">
            <RouteMap />
          </Reveal>
        </section>

        <section className="mx-auto mt-12 grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
          <Checker />
          <div className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl text-ink">Lagos intake</h2>
            {catalog.dropoffs.map((site) => (
              <div key={site.id} className="mt-3 text-sm">
                <p className="font-medium">{site.name}</p>
                <p className="text-ink-soft">{site.address}</p>
                <p className="mt-1 text-muted">{site.hours}</p>
                <p className="mt-2 text-ink-soft">{site.cutoffNote}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="rates" className="mx-auto mt-12 max-w-6xl px-4 sm:px-6">
          <h2 className="font-display text-2xl text-ink">Air rates to the United States</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Per chargeable kilogram after intake, the higher of actual and volumetric weight. The confirmed invoice can differ from a rough estimate.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-card">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 font-medium">Band</th>
                  <th className="px-4 py-3 font-medium">Per kg</th>
                  <th className="px-4 py-3 font-medium">Minimum</th>
                </tr>
              </thead>
              <tbody>
                {air.map((rate) => (
                  <tr key={rate.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      {rate.minKg}–{rate.maxKg ?? "above"} kg
                    </td>
                    <td className="px-4 py-3 tabular-nums">{formatNgn(rate.priceNgn)}</td>
                    <td className="px-4 py-3 tabular-nums">{formatNgn(rate.minChargeNgn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-muted">{air[0]?.dutiesNote}</p>
        </section>

        {catalog.vessels.length ? (
          <section className="mx-auto mt-12 max-w-6xl px-4 sm:px-6">
            <h2 className="font-display text-2xl text-ink">Sea windows</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {catalog.vessels.map((vessel) => (
                <article key={vessel.id} className="rounded-xl border border-line bg-card p-4">
                  <p className="font-mono text-xs text-sea">{vessel.code}</p>
                  <p className="mt-1 font-medium">{vessel.vessel}</p>
                  <p className="mt-2 text-sm text-ink-soft">
                    Cutoff {vessel.cutoff} · Departs {vessel.etd} · Arrives {vessel.eta}
                  </p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}

function Service({
  icon,
  title,
  state,
  body,
}: {
  icon: ReactNode;
  title: string;
  state: string;
  body: string;
}) {
  return (
    <article className="rounded-xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3 text-sea">
        {icon}
        <Badge tone={state === "Paused" ? "warn" : "sea"}>{state}</Badge>
      </div>
      <h2 className="mt-3 font-display text-xl text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{body}</p>
    </article>
  );
}

function Checker() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="rounded-xl border border-line bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        checkItem({ data: { query } })
          .then(setResult)
          .catch((reason) => setError(messageOf(reason)))
          .finally(() => setBusy(false));
      }}
    >
      <h2 className="font-display text-xl text-ink">Can this travel?</h2>
      <p className="mt-1 text-sm text-muted">Search a plain description. Unknown items go to a person, not through silently.</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Dried stockfish, ankara, laptop" />
        <Button type="submit" disabled={busy} className="sm:w-28">
          {busy ? "Checking" : "Check"}
        </Button>
      </div>
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
        {result ? (
          <div className="mt-3 rounded-lg border border-line p-3">
            <Badge tone={toneFor(result.classification)}>{statusLabel(result.classification)}</Badge>
            <p className="mt-2 text-sm text-ink">{result.reason}</p>
            <p className="mt-1 text-sm text-muted">{result.nextAction}</p>
          </div>
        ) : null}
      </div>
      <Link to="/checker" className="mt-3 inline-block text-sm text-sea">
        Open the full checker
      </Link>
    </form>
  );
}
