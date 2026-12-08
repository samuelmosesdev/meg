export function formatNgn(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatKg(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value)} kg`;
}

export function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return "Something went wrong. Try again.";
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  quote_requested: "Quote requested",
  booked: "Booked",
  received: "Received at intake",
  weighed: "Weighed",
  accepted: "Accepted",
  in_transit: "In transit",
  clearance: "Clearance",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  rejected: "Rejected",
  exception: "Exception",
  unpaid: "Unpaid",
  pending: "Pending check",
  verified: "Paid",
  failed: "Payment failed",
  hold: "Compliance hold",
  approved: "Approved",
  declined: "Declined",
  not_required: "No hold",
  matched: "Matches declaration",
  discrepancy: "Discrepancy",
  declared: "Declared",
  allowed: "Allowed",
  restricted: "Restricted",
  prohibited: "Prohibited",
  unknown: "Unknown",
  requested: "Requested",
  quoted: "Quoted",
  sourcing: "Sourcing",
  quality_check: "Quality check",
  packed: "Packed",
  eligibility_check: "Eligibility check",
  blocked: "Blocked",
  closed: "Closed",
  suspended: "Suspended",
  deactivated: "Deactivated",
  active: "Active",
};

export function statusLabel(value: string): string {
  return STATUS_LABEL[value] ?? value;
}

export function roleLabel(role: string): string {
  const labels: Record<string, string> = {
    customer: "Customer",
    intake: "Nigeria intake",
    ops_manager: "Operations manager",
    usa_ops: "USA operations",
    compliance: "Compliance",
    finance: "Finance",
    support: "Customer support",
    procurement: "Farm procurement",
    super_admin: "Super admin",
  };
  return labels[role] ?? role;
}

const UNIT_LABELS: Record<string, string> = { kg: "kg", revenue_ton: "revenue ton" };

/** "0–5 kg", "50 kg and above", "any size (per revenue ton)" — for the rate tables. */
export function formatBand(minKg: number, maxKg: number | null, unit: string): string {
  const label = UNIT_LABELS[unit] ?? unit;
  if (unit === "revenue_ton") return `per ${label}`;
  return maxKg == null ? `${minKg} ${label} and above` : `${minKg}–${maxKg} ${label}`;
}
