import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { saveContact } from "@/lib/meg/api";
import { messageOf, roleLabel } from "@/lib/meg/format";
import { useMe } from "@/components/meg/use-me";
import { Badge, Button, ErrorNote, Field, Page, TextInput } from "@/components/meg/ui";

export const Route = createFileRoute("/app/account")({
  head: () => ({ meta: [{ title: "Account · MEG Freight" }] }),
  component: AccountPage,
});

function AccountPage() {
  const { me, refresh } = useMe();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifySms, setNotifySms] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me) return;
    setFullName(me.fullName);
    setPhone(me.phone ?? "");
    setNotifyEmail(me.notifyEmail);
    setNotifySms(me.notifySms);
    setConfirm(me.contactConfirmed);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sync the form only when the signed-in user changes, so edits are not overwritten
  }, [me?.userId]);

  return (
    <Page className="max-w-xl">
      <h1 className="font-display text-4xl tracking-tight">Account</h1>
      <p className="mt-2 text-sm text-muted">
        {me?.emailVerified
          ? "Your sign-in provider has verified this email."
          : "Password accounts confirm the email and phone here. MEG stores them for alerts; a separate mail code is not sent in this release."}
      </p>
      {me ? (
        <p className="mt-2 text-sm">
          {me.email} · {roleLabel(me.role)} · {me.location}
          {me.contactConfirmed ? <Badge tone="ok">Contact confirmed</Badge> : <Badge tone="warn">Not confirmed</Badge>}
        </p>
      ) : null}
      <form
        className="mt-6 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setSaved("");
          setError("");
          saveContact({ data: { fullName, phone, notifyEmail, notifySms, confirm } })
            .then(async () => {
              await refresh();
              setSaved(confirm ? "Contact confirmed. You can submit bookings." : "Saved. Confirm the checkbox to book.");
            })
            .catch((reason) => setError(messageOf(reason)))
            .finally(() => setBusy(false));
        }}
      >
        <Field label="Name">
          <TextInput value={fullName} onChange={(event) => setFullName(event.target.value)} />
        </Field>
        <Field label="Phone" hint="Nigerian numbers can start with 0 or +234.">
          <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={notifyEmail} onChange={(event) => setNotifyEmail(event.target.checked)} />
          Email alerts
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={notifySms} onChange={(event) => setNotifySms(event.target.checked)} />
          SMS alerts
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
          I confirm MEG can reach me at this email and phone before I use the account to book.
        </label>
        <ErrorNote>{error}</ErrorNote>
        {saved ? <p className="text-sm text-ok">{saved}</p> : null}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving" : "Save contact"}
        </Button>
      </form>
    </Page>
  );
}
