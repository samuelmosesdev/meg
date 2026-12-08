/**
 * Pure MEG business logic — no database, no server runtime.
 * Kept separate from `api.ts` so it can be unit tested (`logic.test.ts`).
 */
import type { Caps } from "@/lib/meg/types";

export const ROLE_SET = new Set([
  "customer",
  "intake",
  "ops_manager",
  "usa_ops",
  "compliance",
  "finance",
  "support",
  "procurement",
  "super_admin",
]);

export function capsFor(role: string): Caps {
  const all = role === "super_admin";
  const has = (roles: string[]) => all || roles.includes(role);
  const ops = has([
    "intake",
    "ops_manager",
    "usa_ops",
    "compliance",
    "finance",
    "support",
    "procurement",
  ]);
  return {
    ops,
    intake: has(["intake", "ops_manager"]),
    compliance: has(["compliance", "ops_manager"]),
    finance: has(["finance"]),
    support: has(["support", "ops_manager"]),
    rates: has(["ops_manager"]),
    rules: has(["ops_manager", "compliance"]),
    staff: all,
    sea: has(["ops_manager"]),
    farms: has(["procurement", "ops_manager"]),
    audit: has(["ops_manager", "finance", "compliance", "support"]),
    quote: has(["ops_manager", "finance"]),
    status: has(["intake", "ops_manager", "usa_ops"]),
  };
}

export function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return "";
}

export function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

export function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function normalizePhone(input: string): string {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    throw new Error("Enter a phone number with country code, for example +234 801 234 5678.");
  }
  if (digits.startsWith("0") && digits.length === 11) return `+234${digits.slice(1)}`;
  return `+${digits}`;
}

export function keywordHit(hay: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i").test(hay);
}

export const CLASS_RANK: Record<string, number> = {
  prohibited: 3,
  restricted: 2,
  unknown: 1,
  allowed: 0,
};

export type Band = {
  id: number;
  mode: string;
  destination: string;
  service: string;
  min_kg: number;
  max_kg: number | null;
  price_ngn: number;
  min_charge_ngn: number;
  unit: string;
  duties_note: string;
};

export function pickBand(bands: Band[], mode: string, destination: string, service: string, measure: number): Band | null {
  return (
    bands.find(
      (band) =>
        band.mode === mode &&
        band.destination === destination &&
        band.service === service &&
        measure >= Number(band.min_kg) &&
        (band.max_kg == null || measure < Number(band.max_kg)),
    ) ?? null
  );
}

export function roundHalf(kg: number): number {
  return Math.ceil(kg * 2 - 1e-9) / 2;
}

export function priceFrom(
  band: Band,
  actualKg: number,
  volumetricKg: number,
  cbm: number,
): { amount: number; chargeable: number; snapshot: string } {
  if (band.unit === "revenue_ton") {
    const tons = Math.max(actualKg / 1000, cbm, 0);
    const chargeable = Math.round(tons * 1000) / 1000;
    const amount = Math.max(Number(band.min_charge_ngn), Math.round(chargeable * Number(band.price_ngn)));
    return {
      amount,
      chargeable,
      snapshot: JSON.stringify({
        unit: "revenue_ton",
        actualKg,
        cbm,
        chargeable,
        rate: Number(band.price_ngn),
        minimum: Number(band.min_charge_ngn),
        amount,
      }),
    };
  }
  const chargeable = roundHalf(Math.max(actualKg, volumetricKg));
  const amount = Math.max(Number(band.min_charge_ngn), Math.round(chargeable * Number(band.price_ngn)));
  return {
    amount,
    chargeable,
    snapshot: JSON.stringify({
      unit: "kg",
      actualKg,
      volumetricKg,
      chargeableKg: chargeable,
      rate: Number(band.price_ngn),
      minimum: Number(band.min_charge_ngn),
      amount,
    }),
  };
}
