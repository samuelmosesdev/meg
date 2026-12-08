import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  adminSettings,
  listRatesAdmin,
  listRules,
  listStaff,
  saveNotice,
  saveRate,
  saveRule,
  saveSettings,
  saveStaff,
  searchAudit,
} from "@/lib/meg/api";
import { formatBand, formatNgn, formatWhen, messageOf, roleLabel, statusLabel } from "@/lib/meg/format";
import { STAFF_ROLES } from "@/lib/meg/types";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Field, Page, SelectInput, TextArea, TextInput, toneFor } from "@/components/meg/ui";

export const Route = createFileRoute("/ops/control")({
  head: () => ({ meta: [{ title: "Control · MEG Freight" }] }),
  component: Control,
});

type Tab = "rates" | "rules" | "staff" | "audit" | "desk";

function Control() {
  const { me } = useMe();
  const tabs: Tab[] = [];
  if (me?.caps.rates || me?.caps.staff) tabs.push("rates", "desk");
  if (me?.caps.rules || me?.caps.staff) tabs.push("rules");
  if (me?.caps.staff) tabs.push("staff");
  if (me?.caps.audit || me?.caps.staff) tabs.push("audit");
  const [tab, setTab] = useState<Tab>(tabs[0] ?? "rates");
  const [error, setError] = useState("");

  return (
    <Page>
      <h1 className="font-display text-4xl tracking-tight">Control</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">Rates, restriction rules, staff access, notices, and the audit trail. Changes are recorded with the signed-in staff member.</p>
      <div className="mt-4 flex gap-2 overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={item === tab ? "rounded-md bg-card px-3 py-2 text-sm font-medium" : "rounded-md px-3 py-2 text-sm text-ink-soft"}
          >
            {item === "desk" ? "Notices" : item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-4">
        {tab === "rates" ? <Rates onError={setError} /> : null}
        {tab === "rules" ? <Rules onError={setError} /> : null}
        {tab === "staff" ? <Staff onError={setError} /> : null}
        {tab === "audit" ? <Audit onError={setError} /> : null}
        {tab === "desk" ? <Desk onError={setError} /> : null}
      </div>
    </Page>
  );
}

function Rates({ onError }: { onError: (message: string) => void }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listRatesAdmin>>>([]);
  const [mode, setMode] = useState("air");
  const [destination, setDestination] = useState("United States");
  const [service, setService] = useState("door_to_door");
  const [minKg, setMinKg] = useState("0");
  const [maxKg, setMaxKg] = useState("");
  const [priceNgn, setPriceNgn] = useState("");
  const [minChargeNgn, setMinChargeNgn] = useState("");
  const [unit, setUnit] = useState("kg");
  const [dutiesNote, setDutiesNote] = useState("Customs duties, taxes, and exceptional exams are excluded.");

  function load() {
    listRatesAdmin()
      .then(setRows)
      .catch((reason) => onError(messageOf(reason)));
  }
  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    saveRate({
      data: {
        mode,
        destination,
        service,
        minKg: Number(minKg),
        maxKg: maxKg === "" ? null : Number(maxKg),
        priceNgn: Number(priceNgn),
        minChargeNgn: Number(minChargeNgn),
        unit,
        dutiesNote,
        active: true,
      },
    })
      .then(() => {
        setPriceNgn("");
        load();
      })
      .catch((reason) => onError(messageOf(reason)));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
      <div className="space-y-2">
        {rows.map((row) => (
          <article key={row.id} className="rounded-xl border border-line bg-card p-3 text-sm">
            <p className="font-medium">
              {row.mode} · {row.destination} · {row.service === "door_to_door" ? "Door to door" : "Warehouse"}
            </p>
            <p className="text-muted">
              {formatBand(row.minKg, row.maxKg, row.unit)} · {formatNgn(row.priceNgn)} · min {formatNgn(row.minChargeNgn)}
              {row.active ? "" : " · paused"}
            </p>
          </article>
        ))}
      </div>
      <form className="space-y-3 rounded-xl border border-line bg-card p-4" onSubmit={submit}>
        <h2 className="font-display text-xl">Add a band</h2>
        <SelectInput value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="air">Air</option>
          <option value="sea">Sea</option>
          <option value="worldwide">Worldwide</option>
        </SelectInput>
        <TextInput value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="Destination" />
        <SelectInput value={service} onChange={(event) => setService(event.target.value)}>
          <option value="door_to_door">Door to door</option>
          <option value="warehouse">Warehouse</option>
        </SelectInput>
        <div className="grid grid-cols-2 gap-2">
          <TextInput value={minKg} onChange={(event) => setMinKg(event.target.value)} placeholder="Min" />
          <TextInput value={maxKg} onChange={(event) => setMaxKg(event.target.value)} placeholder="Max, blank = open" />
          <TextInput value={priceNgn} onChange={(event) => setPriceNgn(event.target.value)} placeholder="Price NGN" required />
          <TextInput value={minChargeNgn} onChange={(event) => setMinChargeNgn(event.target.value)} placeholder="Minimum NGN" required />
        </div>
        <SelectInput value={unit} onChange={(event) => setUnit(event.target.value)}>
          <option value="kg">Per kg</option>
          <option value="revenue_ton">Per revenue ton</option>
        </SelectInput>
        <TextArea value={dutiesNote} onChange={(event) => setDutiesNote(event.target.value)} rows={3} />
        <Button type="submit">Save rate</Button>
      </form>
    </div>
  );
}

function Rules({ onError }: { onError: (message: string) => void }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listRules>>>([]);
  const [keyword, setKeyword] = useState("");
  const [classification, setClassification] = useState("restricted");
  const [reason, setReason] = useState("");
  const [nextAction, setNextAction] = useState("");

  function load() {
    listRules()
      .then(setRows)
      .catch((reasonError) => onError(messageOf(reasonError)));
  }
  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
      <div className="space-y-2">
        {rows.map((row) => (
          <article key={row.id} className="rounded-xl border border-line bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{row.keyword}</p>
              <Badge tone={toneFor(row.classification)}>{statusLabel(row.classification)}</Badge>
              {!row.active ? <Badge>Off</Badge> : null}
            </div>
            <p className="text-sm text-muted">{row.reason}</p>
            <p className="text-xs text-muted">{row.next_action}</p>
            <Button
              variant="ghost"
              className="mt-1 h-9 px-2"
              onClick={() =>
                saveRule({
                  data: {
                    id: row.id,
                    keyword: row.keyword,
                    classification: row.classification,
                    reason: row.reason,
                    nextAction: row.next_action,
                    active: !row.active,
                  },
                })
                  .then(load)
                  .catch((reasonError) => onError(messageOf(reasonError)))
              }
            >
              {row.active ? "Pause rule" : "Turn on"}
            </Button>
          </article>
        ))}
      </div>
      <form
        className="space-y-3 rounded-xl border border-line bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          saveRule({ data: { keyword, classification, reason, nextAction, active: true } })
            .then(() => {
              setKeyword("");
              setReason("");
              setNextAction("");
              load();
            })
            .catch((reasonError) => onError(messageOf(reasonError)));
        }}
      >
        <h2 className="font-display text-xl">New rule</h2>
        <TextInput value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Keyword" required />
        <SelectInput value={classification} onChange={(event) => setClassification(event.target.value)}>
          <option value="allowed">Allowed</option>
          <option value="restricted">Restricted</option>
          <option value="prohibited">Prohibited</option>
          <option value="unknown">Unknown</option>
        </SelectInput>
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} placeholder="Why" required />
        <TextArea value={nextAction} onChange={(event) => setNextAction(event.target.value)} rows={2} placeholder="What the customer should do" />
        <Button type="submit">Save rule</Button>
      </form>
    </div>
  );
}

function Staff({ onError }: { onError: (message: string) => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof listStaff>> | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("intake");
  const [location, setLocation] = useState("nigeria");

  function load() {
    listStaff()
      .then(setData)
      .catch((reason) => onError(messageOf(reason)));
  }
  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
      <div className="space-y-2">
        {data?.people.map((person) => (
          <article key={person.user_id} className="rounded-xl border border-line bg-card p-3">
            <p className="font-medium">{person.full_name}</p>
            <p className="text-sm text-muted">
              {person.email} · {roleLabel(person.role)} · {person.location}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone={toneFor(person.status)}>{statusLabel(person.status)}</Badge>
              {person.role !== "customer" && person.status === "active" ? (
                <Button
                  variant="secondary"
                  className="h-9"
                  onClick={() =>
                    saveStaff({
                      data: {
                        userId: person.user_id,
                        email: person.email,
                        fullName: person.full_name,
                        role: person.role,
                        location: person.location,
                        status: "suspended",
                      },
                    })
                      .then(load)
                      .catch((reason) => onError(messageOf(reason)))
                  }
                >
                  Suspend
                </Button>
              ) : null}
              {person.status !== "active" ? (
                <Button
                  className="h-9"
                  onClick={() =>
                    saveStaff({
                      data: {
                        userId: person.user_id,
                        email: person.email,
                        fullName: person.full_name,
                        role: person.role === "customer" ? "intake" : person.role,
                        location: person.location,
                        status: "active",
                      },
                    })
                      .then(load)
                      .catch((reason) => onError(messageOf(reason)))
                  }
                >
                  Reactivate
                </Button>
              ) : null}
            </div>
          </article>
        ))}
        {data?.invites.length ? <h2 className="pt-2 font-display text-xl">Waiting to sign up</h2> : null}
        {data?.invites.map((invite) => (
          <p key={invite.id} className="text-sm text-muted">
            {invite.full_name} · {invite.email} · {roleLabel(invite.role)} · {invite.location}
          </p>
        ))}
      </div>
      <form
        className="space-y-3 rounded-xl border border-line bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          saveStaff({ data: { email, fullName, role, location, userId: "", status: "active" } })
            .then(() => {
              setEmail("");
              setFullName("");
              load();
            })
            .catch((reason) => onError(messageOf(reason)));
        }}
      >
        <h2 className="font-display text-xl">Invite staff</h2>
        <p className="text-xs text-muted">They create their own password on the sign-in page with this email. The role applies the first time that email is used.</p>
        <Field label="Name">
          <TextInput value={fullName} onChange={(event) => setFullName(event.target.value)} required />
        </Field>
        <Field label="Email">
          <TextInput type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Role">
          <SelectInput value={role} onChange={(event) => setRole(event.target.value)}>
            {STAFF_ROLES.map((value) => (
              <option key={value} value={value}>
                {roleLabel(value)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Location">
          <SelectInput value={location} onChange={(event) => setLocation(event.target.value)}>
            <option value="nigeria">Nigeria</option>
            <option value="usa">United States</option>
            <option value="all">All locations</option>
          </SelectInput>
        </Field>
        <Button type="submit">Save invite</Button>
      </form>
    </div>
  );
}

function Audit({ onError }: { onError: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof searchAudit>>>([]);
  function load(next = query) {
    searchAudit({ data: { query: next } })
      .then(setRows)
      .catch((reason) => onError(messageOf(reason)));
  }
  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Weight, payment, status, name" />
        <Button type="submit">Search</Button>
      </form>
      <ul className="mt-4 space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-xl border border-line bg-card p-3 text-sm">
            <p className="font-medium">
              {row.actor} · {row.action}
            </p>
            <p className="text-muted">
              {row.entity} {row.entityId} · {row.detail}
              {row.reason ? ` · ${row.reason}` : ""}
            </p>
            <p className="text-xs text-muted">{formatWhen(row.createdAt)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Desk({ onError }: { onError: (message: string) => void }) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<{ id: number; title: string; body: string; active: boolean }[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  function load() {
    adminSettings()
      .then((next) => {
        setSettings(next.settings);
        setNotices(next.notices);
      })
      .catch((reason) => onError(messageOf(reason)));
  }
  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form
        className="space-y-3 rounded-xl border border-line bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          saveSettings({ data: { settings } })
            .then(load)
            .catch((reason) => onError(messageOf(reason)));
        }}
      >
        <h2 className="font-display text-xl">Service switches</h2>
        {["air_open", "sea_open", "worldwide_open"].map((key) => (
          <label key={key} className="flex items-center justify-between gap-3 text-sm">
            <span>{key.replaceAll("_", " ")}</span>
            <input
              type="checkbox"
              checked={settings[key] !== "false"}
              onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.checked ? "true" : "false" }))}
            />
          </label>
        ))}
        <Field label="Account name">
          <TextInput value={settings.bank_name ?? ""} onChange={(event) => setSettings((current) => ({ ...current, bank_name: event.target.value }))} />
        </Field>
        <Field label="Bank">
          <TextInput value={settings.bank_bank ?? ""} onChange={(event) => setSettings((current) => ({ ...current, bank_bank: event.target.value }))} />
        </Field>
        <Field label="Account number">
          <TextInput value={settings.bank_number ?? ""} onChange={(event) => setSettings((current) => ({ ...current, bank_number: event.target.value }))} />
        </Field>
        <Button type="submit">Save settings</Button>
      </form>
      <div className="space-y-3">
        {notices.map((notice) => (
          <article key={notice.id} className="rounded-xl border border-line bg-card p-3">
            <p className="font-medium">{notice.title}</p>
            <p className="text-sm text-muted">{notice.body}</p>
            <Button
              variant="ghost"
              className="mt-1 h-9 px-2"
              onClick={() =>
                saveNotice({ data: { id: notice.id, title: notice.title, body: notice.body, active: !notice.active } })
                  .then(load)
                  .catch((reason) => onError(messageOf(reason)))
              }
            >
              {notice.active ? "Hide notice" : "Publish notice"}
            </Button>
          </article>
        ))}
        <form
          className="space-y-2 rounded-xl border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveNotice({ data: { title, body, active: true } })
              .then(() => {
                setTitle("");
                setBody("");
                load();
              })
              .catch((reason) => onError(messageOf(reason)));
          }}
        >
          <h2 className="font-display text-xl">New notice</h2>
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title" required />
          <TextArea value={body} onChange={(event) => setBody(event.target.value)} rows={3} placeholder="Shown on the homepage" required />
          <Button type="submit">Publish</Button>
        </form>
      </div>
    </div>
  );
}
