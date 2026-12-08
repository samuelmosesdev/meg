import { createFileRoute, Navigate, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { authClient, GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { messageOf } from "@/lib/meg/format";
import { Mark, Button, ErrorNote, Field, TextInput } from "@/components/meg/ui";

// Google / X sign-in goes through the Grok auth broker; set VITE_SOCIAL_LOGIN=false to hide it locally.
const SOCIAL_LOGIN = import.meta.env.VITE_SOCIAL_LOGIN !== "false";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in · MEG Freight" }] }),
  component: Login,
});

function Login() {
  const { user, isPending } = useCurrentUserState();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("up");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (isPending) return <main className="min-h-screen bg-paper" />;
  if (user) return <Navigate to="/app" />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "up") {
        if (name.trim().length < 2) throw new Error("Enter your name.");
        const created = await authClient.signUp.email({ email: email.trim(), password, name: name.trim() });
        if (created.error) throw new Error(created.error.message || "Could not create the account.");
      }
      const signed = await authClient.signIn.email({ email: email.trim(), password });
      if (signed.error) throw new Error(signed.error.message || "Could not sign in.");
      await router.invalidate();
      await router.navigate({ to: "/app" });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-paper px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-line bg-card p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <Mark />
          <p className="font-display text-xl">MEG</p>
        </div>
        <h1 className="mt-4 font-display text-3xl tracking-tight">{mode === "up" ? "Create your account" : "Sign in"}</h1>
        <p className="mt-2 text-sm text-muted">
          {mode === "up"
            ? "Create an account to declare items, book air freight, pay after weighing and track your shipments."
            : "Sign in to see your bookings, box numbers and payment status."}
        </p>
        <form className="mt-5 space-y-3" onSubmit={submit}>
          {mode === "up" ? (
            <Field label="Full name">
              <TextInput value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </Field>
          ) : null}
          <Field label="Email">
            <TextInput type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </Field>
          <Field label="Password" hint="At least 8 characters.">
            <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} required minLength={8} />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Please wait" : mode === "up" ? "Create account" : "Sign in"}
          </Button>
        </form>
        <button type="button" className="mt-3 text-sm text-sea" onClick={() => setMode(mode === "up" ? "in" : "up")}>
          {mode === "up" ? "Already registered? Sign in" : "New to MEG? Create an account"}
        </button>
        {SOCIAL_LOGIN ? (
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            {GROK_PROVIDERS.map((provider) => (
              <Button
                key={provider.providerId}
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => signIn(provider.providerId, { callbackURL: "/app" })}
              >
                Continue with {provider.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </main>
  );
}
