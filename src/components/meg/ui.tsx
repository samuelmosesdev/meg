import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "./cn";

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-sea" />
      <path d="M7 23c5-1 8-9 18-13" className="stroke-card" fill="none" strokeWidth="1.7" />
      <circle cx="7" cy="23" r="1.7" className="fill-card" />
      <circle cx="25" cy="10" r="1.7" className="fill-card" />
    </svg>
  );
}

const buttonStyles = {
  primary: "btn-shine bg-sea text-card shadow-sm hover:bg-sea-deep hover:shadow-md",
  secondary: "border border-line bg-card text-ink hover:border-sea/30 hover:bg-card-2",
  ghost: "text-ink hover:bg-card-2",
  danger: "bg-bad text-card hover:opacity-90",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-[background-color,box-shadow,transform,border-color] duration-200 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
        buttonStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

const control =
  "h-11 w-full rounded-md border border-line bg-card px-3 text-sm text-ink transition-[border-color,box-shadow] placeholder:text-muted focus:border-sea focus:outline-none focus:ring-4 focus:ring-sea/15";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, props.className)} {...props} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(control, props.className)} {...props} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, "h-auto py-2", props.className)} {...props} />;
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-line bg-card p-4 shadow-[var(--shadow-soft)]",
        className,
      )}
    >
      {title ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-medium tracking-tight text-ink">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const tones = {
  neutral: "bg-card-2 text-ink-soft",
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  bad: "bg-bad-bg text-bad",
  hold: "bg-hold-bg text-hold",
  sea: "bg-foam text-sea-deep",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-2 py-1 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- tiny helper shared with route files
export function toneFor(value: string): keyof typeof tones {
  if (
    ["allowed", "verified", "delivered", "approved", "not_required", "matched", "active"].includes(
      value,
    )
  )
    return "ok";
  if (["restricted", "pending", "quote_requested", "weighed", "booked"].includes(value))
    return "warn";
  if (["prohibited", "rejected", "failed", "deactivated"].includes(value)) return "bad";
  if (["unknown", "hold", "exception", "discrepancy", "suspended"].includes(value)) return "hold";
  if (["accepted", "in_transit", "clearance", "out_for_delivery", "paid"].includes(value))
    return "sea";
  return "neutral";
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-md bg-bad-bg px-3 py-2 text-sm text-bad">{children}</p>;
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("mx-auto w-full max-w-6xl px-4 py-6 sm:px-6", className)}>{children}</main>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center">
      <p className="font-medium text-ink">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
    </div>
  );
}
