import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql, type Sql } from "@/lib/db";
import type {
  AddressRow,
  Caps,
  Catalog,
  CheckResult,
  Classification,
  FarmRequest,
  Me,
  Mode,
  NotificationRow,
  PublicTrack,
  SaveShipmentInput,
  ServiceLevel,
  Shipment,
  ShipmentSummary,
} from "@/lib/meg/types";
import { TRACKING_EVENTS } from "@/lib/meg/types";
import {
  CLASS_RANK,
  ROLE_SET,
  capsFor,
  iso,
  keywordHit,
  normalizePhone,
  num,
  pad,
  pickBand,
  priceFrom,
  roundHalf,
  text,
  type Band,
} from "@/lib/meg/logic";

const BOOTSTRAP_ADMIN_EMAIL = (process.env.MEG_BOOTSTRAP_ADMIN_EMAIL ?? "").trim().toLowerCase();

type ProfileRow = {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  location: string;
  contact_confirmed: boolean;
  notify_email: boolean;
  notify_sms: boolean;
  status: string;
};

async function classifyText(sql: Sql, description: string): Promise<{
  classification: Classification;
  reason: string;
  nextAction: string;
  matchedKeyword: string | null;
}> {
  const rules = await sql.query<{
    keyword: string;
    classification: string;
    reason: string;
    next_action: string;
  }>(
    `select keyword, classification, reason, next_action from restriction_rules where active = true`,
  );
  const hits = rules.filter((rule) => keywordHit(description, rule.keyword));
  if (!hits.length) {
    return {
      classification: "unknown",
      reason:
        "This description is not on the MEG route list. Unknown goods cannot be accepted until a compliance officer reviews them.",
      nextAction: "Use a plainer description, or leave it for compliance. It will not pass intake silently.",
      matchedKeyword: null,
    };
  }
  hits.sort(
    (a, b) =>
      (CLASS_RANK[b.classification] ?? 0) - (CLASS_RANK[a.classification] ?? 0) ||
      b.keyword.length - a.keyword.length,
  );
  const top = hits[0];
  const classification = (["allowed", "restricted", "prohibited", "unknown"].includes(top.classification)
    ? top.classification
    : "unknown") as Classification;
  return {
    classification,
    reason: top.reason,
    nextAction: top.next_action,
    matchedKeyword: top.keyword,
  };
}

async function audit(
  sql: Sql,
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  detail: string,
  reason = "",
) {
  await sql.query(
    `insert into audit_logs (actor_id, action, entity, entity_id, detail, reason) values ($1,$2,$3,$4,$5,$6)`,
    [actorId, action, entity, entityId, detail.slice(0, 500), reason.slice(0, 300)],
  );
}

async function nextCounter(sql: Sql, name: string): Promise<number> {
  await sql.query(
    `insert into meg_counters (name, value) values ($1, 0) on conflict (name) do nothing`,
    [name],
  );
  const rows = await sql.query<{ value: number }>(
    `update meg_counters set value = value + 1 where name = $1 returning value`,
    [name],
  );
  return rows[0]?.value ?? 1;
}

async function setting(sql: Sql, key: string): Promise<string> {
  const rows = await sql.query<{ value: string }>(`select value from settings where key = $1`, [key]);
  return rows[0]?.value ?? "";
}

async function flag(sql: Sql, key: string): Promise<boolean> {
  return (await setting(sql, key)) !== "false";
}

function mapMe(row: ProfileRow, emailVerified: boolean): Me {
  return {
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    emailVerified,
    phone: row.phone,
    role: row.role,
    location: row.location,
    contactConfirmed: row.contact_confirmed,
    notifyEmail: row.notify_email,
    notifySms: row.notify_sms,
    status: row.status,
    caps: capsFor(row.role),
  };
}

async function ensureProfile(sql: Sql, userId: string): Promise<Me> {
  const users = await sql.query<{ name: string; email: string; emailVerified: boolean }>(
    `select name, email, "emailVerified" from "user" where id = $1`,
    [userId],
  );
  const user = users[0];
  if (!user) throw new Error("Account not found.");
  const email = user.email.toLowerCase();
  const existing = await sql.query<ProfileRow>(`select * from profiles where user_id = $1`, [userId]);
  if (!existing[0]) {
    const admins = await sql.query<{ n: number }>(
      `select count(*)::int as n from profiles where role = 'super_admin' and status = 'active'`,
    );
    const invites = await sql.query<{ role: string; location: string; full_name: string }>(
      `select role, location, full_name from staff_invites where email = $1 and consumed_at is null`,
      [email],
    );
    let role = "customer";
    let location = "nigeria";
    let name = user.name || "MEG customer";
    if (invites[0] && ROLE_SET.has(invites[0].role)) {
      role = invites[0].role;
      location = invites[0].location || "nigeria";
      name = invites[0].full_name || name;
      await sql.query(`update staff_invites set consumed_at = now() where email = $1`, [email]);
    } else if ((admins[0]?.n ?? 0) === 0 && (!BOOTSTRAP_ADMIN_EMAIL || BOOTSTRAP_ADMIN_EMAIL === email)) {
      // First account on an empty workspace becomes super admin. Set
      // MEG_BOOTSTRAP_ADMIN_EMAIL to restrict that to one address (recommended in production).
      role = "super_admin";
      location = "all";
    }
    await sql.query(
      `insert into profiles (user_id, full_name, email, role, location) values ($1,$2,$3,$4,$5)
       on conflict (user_id) do nothing`,
      [userId, name.slice(0, 120), email, role, location],
    );
  }
  const again = await sql.query<ProfileRow>(`select * from profiles where user_id = $1`, [userId]);
  const profile = again[0];
  if (!profile) throw new Error("Profile could not be created.");
  if (profile.email !== email) {
    await sql.query(`update profiles set email = $2 where user_id = $1`, [userId, email]);
    profile.email = email;
  }
  if (profile.role === "customer") {
    const invites = await sql.query<{ role: string; location: string }>(
      `select role, location from staff_invites where email = $1 and consumed_at is null`,
      [email],
    );
    if (invites[0] && ROLE_SET.has(invites[0].role)) {
      await sql.query(
        `update profiles set role = $2, location = $3 where user_id = $1`,
        [userId, invites[0].role, invites[0].location || "nigeria"],
      );
      await sql.query(`update staff_invites set consumed_at = now() where email = $1`, [email]);
      profile.role = invites[0].role;
      profile.location = invites[0].location || "nigeria";
    }
  }
  return mapMe(profile, Boolean(user.emailVerified));
}

async function requireActive(sql: Sql, userId: string): Promise<Me> {
  const me = await ensureProfile(sql, userId);
  if (me.status !== "active") throw new Error("This account is not active.");
  return me;
}

function assertCap(me: Me, cap: keyof Caps) {
  if (!me.caps[cap]) throw new Error("Your role cannot perform that action.");
}

function assertPlace(me: Me, place: "nigeria" | "usa" | "any") {
  if (place === "any") return;
  if (me.role === "super_admin" || me.role === "ops_manager" || me.location === "all") return;
  if (me.location !== place) throw new Error("Your account is limited to another location.");
}

async function loadBands(sql: Sql): Promise<Band[]> {
  return sql.query<Band>(
    `select id, mode, destination, service, min_kg, max_kg, price_ngn, min_charge_ngn, unit, duties_note
     from rate_bands where active = true order by mode, destination, min_kg`,
  );
}

async function notify(sql: Sql, userId: string | null, bookingId: number, message: string, channel = "in_app") {
  await sql.query(
    `insert into notifications (user_id, booking_id, channel, message) values ($1,$2,$3,$4)`,
    [userId, bookingId, channel, message.slice(0, 400)],
  );
}

async function addEvent(
  sql: Sql,
  bookingId: number,
  status: string,
  label: string,
  location: string,
  note: string,
  actorId: string | null,
  visible = true,
) {
  await sql.query(
    `insert into shipment_events (booking_id, status, label, location, note, actor_id, public_visible)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [bookingId, status, label, location, note.slice(0, 400), actorId, visible],
  );
}

type BookingRow = {
  id: number;
  user_id: string;
  reference: string | null;
  mode: Mode;
  status: string;
  purpose: string;
  destination_country: string;
  service: ServiceLevel;
  door_to_door: boolean;
  sender_name: string;
  sender_phone: string;
  sender_line1: string;
  sender_city: string;
  sender_state: string;
  sender_country: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_line1: string;
  recipient_city: string;
  recipient_state: string;
  recipient_postal: string;
  recipient_country: string;
  estimated_pieces: number | null;
  estimated_weight_kg: number | null;
  estimated_cbm: number | null;
  verified_weight_kg: number | null;
  chargeable_kg: number | null;
  quote_ngn: number | null;
  charge_ngn: number | null;
  rate_snapshot: string | null;
  payment_status: string;
  compliance_status: string;
  dropoff_deadline: string | null;
  carrier_name: string | null;
  carrier_tracking: string | null;
  undeclared_note: string | null;
  duties_note: string | null;
  created_at: unknown;
  updated_at: unknown;
};

async function boxIdsFor(sql: Sql, ids: number[]): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (!ids.length) return map;
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(",");
  const rows = await sql.query<{ booking_id: number; box_id: string }>(
    `select booking_id, box_id from pieces where booking_id in (${placeholders}) and box_id is not null order by piece_index`,
    ids,
  );
  for (const row of rows) {
    const list = map.get(row.booking_id) ?? [];
    list.push(row.box_id);
    map.set(row.booking_id, list);
  }
  return map;
}

function summaryOf(row: BookingRow, boxes: string[], customerName?: string): ShipmentSummary {
  return {
    id: row.id,
    reference: row.reference,
    mode: row.mode,
    status: row.status,
    destinationCountry: row.destination_country,
    recipientCity: row.recipient_city,
    senderCity: row.sender_city,
    paymentStatus: row.payment_status,
    complianceStatus: row.compliance_status,
    chargeNgn: num(row.charge_ngn),
    quoteNgn: num(row.quote_ngn),
    verifiedWeightKg: num(row.verified_weight_kg),
    doorToDoor: row.door_to_door,
    service: row.service,
    updatedAt: iso(row.updated_at),
    boxIds: boxes,
    customerName,
  };
}

async function bundle(sql: Sql, row: BookingRow, customerName?: string, withBank = false): Promise<Shipment> {
  const [items, pieces, events, invoices, payments, delivery, cases, boxes] = await Promise.all([
    sql.query<{
      id: number;
      description: string;
      quantity: number;
      declared_value_ngn: number;
      purpose: string;
      classification: Classification;
      classification_reason: string;
      next_action: string;
      matched_keyword: string | null;
      inspection_status: string;
      inspection_notes: string;
    }>(
      `select id, description, quantity, declared_value_ngn, purpose, classification, classification_reason, next_action, matched_keyword, inspection_status, inspection_notes
       from shipment_items where booking_id = $1 order by id`,
      [row.id],
    ),
    sql.query<{
      id: number;
      piece_index: number;
      weight_kg: number;
      length_cm: number;
      width_cm: number;
      height_cm: number;
      box_id: string | null;
    }>(
      `select id, piece_index, weight_kg, length_cm, width_cm, height_cm, box_id from pieces where booking_id = $1 order by piece_index`,
      [row.id],
    ),
    sql.query<{
      id: number;
      status: string;
      label: string;
      location: string;
      note: string;
      created_at: unknown;
      public_visible: boolean;
    }>(
      `select id, status, label, location, note, created_at, public_visible from shipment_events where booking_id = $1 order by created_at, id`,
      [row.id],
    ),
    sql.query<{
      id: number;
      number: string;
      amount_ngn: number;
      status: string;
      duties_note: string;
      issued_at: unknown;
    }>(`select id, number, amount_ngn, status, duties_note, issued_at from invoices where booking_id = $1`, [row.id]),
    sql.query<{
      id: number;
      amount_ngn: number;
      method: string;
      reference: string;
      status: string;
      note: string;
      created_at: unknown;
    }>(
      `select id, amount_ngn, method, reference, status, note, created_at from payments where booking_id = $1 order by id`,
      [row.id],
    ),
    sql.query<{ receiver_name: string; note: string; delivered_at: unknown }>(
      `select receiver_name, note, delivered_at from delivery_records where booking_id = $1`,
      [row.id],
    ),
    sql.query<{ id: number; kind: string; note: string; status: string; created_at: unknown }>(
      `select id, kind, note, status, created_at from support_cases where booking_id = $1 order by id desc`,
      [row.id],
    ),
    boxIdsFor(sql, [row.id]),
  ]);
  const invoice = invoices[0];
  const proof = delivery[0];
  let bank: Shipment["bank"] = null;
  if (withBank && num(row.charge_ngn) != null) {
    bank = {
      name: await setting(sql, "bank_name"),
      bank: await setting(sql, "bank_bank"),
      number: await setting(sql, "bank_number"),
      note: await setting(sql, "bank_note"),
    };
  }
  return {
    ...summaryOf(row, boxes.get(row.id) ?? [], customerName),
    purpose: row.purpose,
    sender: {
      name: row.sender_name,
      phone: row.sender_phone,
      line1: row.sender_line1,
      city: row.sender_city,
      state: row.sender_state,
      postal: "",
      country: row.sender_country,
    },
    recipient: {
      name: row.recipient_name,
      phone: row.recipient_phone,
      line1: row.recipient_line1,
      city: row.recipient_city,
      state: row.recipient_state,
      postal: row.recipient_postal,
      country: row.recipient_country,
    },
    estimatedPieces: num(row.estimated_pieces),
    estimatedWeightKg: num(row.estimated_weight_kg),
    estimatedCbm: num(row.estimated_cbm),
    chargeableKg: num(row.chargeable_kg),
    rateSnapshot: row.rate_snapshot,
    dropoffDeadline: row.dropoff_deadline,
    carrierName: row.carrier_name,
    carrierTracking: row.carrier_tracking,
    undeclaredNote: row.undeclared_note,
    dutiesNote: row.duties_note,
    createdAt: iso(row.created_at),
    items: items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      declaredValueNgn: Number(item.declared_value_ngn),
      purpose: item.purpose,
      classification: item.classification,
      classificationReason: item.classification_reason,
      nextAction: item.next_action,
      matchedKeyword: item.matched_keyword,
      inspectionStatus: item.inspection_status,
      inspectionNotes: item.inspection_notes,
    })),
    pieces: pieces.map((piece) => ({
      id: piece.id,
      pieceIndex: piece.piece_index,
      weightKg: Number(piece.weight_kg),
      lengthCm: Number(piece.length_cm),
      widthCm: Number(piece.width_cm),
      heightCm: Number(piece.height_cm),
      boxId: piece.box_id,
    })),
    events: events
      .filter((event) => event.public_visible)
      .map((event) => ({
        id: event.id,
        status: event.status,
        label: event.label,
        location: event.location,
        note: event.note,
        createdAt: iso(event.created_at),
      })),
    invoice: invoice
      ? {
          id: invoice.id,
          number: invoice.number,
          amountNgn: Number(invoice.amount_ngn),
          status: invoice.status,
          dutiesNote: invoice.duties_note,
          issuedAt: iso(invoice.issued_at),
        }
      : null,
    payments: payments.map((payment) => ({
      id: payment.id,
      amountNgn: Number(payment.amount_ngn),
      method: payment.method,
      reference: payment.reference,
      status: payment.status,
      note: payment.note,
      createdAt: iso(payment.created_at),
    })),
    delivery: proof
      ? { receiverName: proof.receiver_name, note: proof.note, deliveredAt: iso(proof.delivered_at) }
      : null,
    cases: cases.map((item) => ({
      id: item.id,
      kind: item.kind,
      note: item.note,
      status: item.status,
      createdAt: iso(item.created_at),
    })),
    bank,
  };
}

async function bookingById(sql: Sql, id: number): Promise<BookingRow> {
  const rows = await sql.query<BookingRow>(`select * from bookings where id = $1`, [id]);
  if (!rows[0]) throw new Error("Shipment not found.");
  return rows[0];
}

async function upsertInvoice(sql: Sql, row: BookingRow, amount: number, duties: string) {
  const existing = await sql.query<{ id: number; status: string }>(
    `select id, status from invoices where booking_id = $1`,
    [row.id],
  );
  if (!existing[0]) {
    const year = new Date().getUTCFullYear();
    const n = await nextCounter(sql, `inv_${year}`);
    const number = `MEG-INV-${year}-${pad(n, 6)}`;
    await sql.query(
      `insert into invoices (booking_id, user_id, number, amount_ngn, status, duties_note) values ($1,$2,$3,$4,'issued',$5)`,
      [row.id, row.user_id, number, amount, duties],
    );
    return;
  }
  if (existing[0].status !== "paid") {
    await sql.query(`update invoices set amount_ngn = $2, duties_note = $3, status = 'issued' where booking_id = $1`, [
      row.id,
      amount,
      duties,
    ]);
  }
}

async function tryAssign(sql: Sql, actorId: string, bookingId: number) {
  const row = await bookingById(sql, bookingId);
  if (row.status === "rejected" || row.status === "draft") return;
  const pieces = await sql.query<{ id: number; box_id: string | null; piece_index: number }>(
    `select id, box_id, piece_index from pieces where booking_id = $1 order by piece_index`,
    [bookingId],
  );
  if (!pieces.length || pieces.every((piece) => piece.box_id)) return;
  const items = await sql.query<{ classification: string; inspection_status: string }>(
    `select classification, inspection_status from shipment_items where booking_id = $1`,
    [bookingId],
  );
  const active = items.filter((item) => item.inspection_status !== "rejected");
  if (!active.length) return;
  if (active.some((item) => item.classification === "prohibited")) return;
  if (active.some((item) => item.inspection_status === "declared")) return;
  const complianceOk = row.compliance_status === "approved" || row.compliance_status === "not_required";
  if (!complianceOk || row.payment_status !== "verified" || num(row.charge_ngn) == null) return;
  const dest = row.destination_country === "United States" ? "US" : row.destination_country.slice(0, 2).toUpperCase();
  let sequencePiece = 0;
  for (const piece of pieces) {
    sequencePiece += 1;
    if (piece.box_id) continue;
    const seq = await nextCounter(sql, "box");
    const boxId = `MEG-NG-${dest}-${pad(seq, 7)}-B${pad(sequencePiece, 2)}`;
    await sql.query(`update pieces set box_id = $2 where id = $1 and box_id is null`, [piece.id, boxId]);
  }
  await sql.query(`update bookings set status = 'accepted', updated_at = now() where id = $1`, [bookingId]);
  await addEvent(
    sql,
    bookingId,
    "accepted",
    "Box numbers assigned",
    "Isolo, Lagos",
    "Assigned after verified weight, compliance clearance, and confirmed payment.",
    actorId,
  );
  const reference = row.reference ?? `booking ${row.id}`;
  await notify(sql, row.user_id, bookingId, `${reference}: box numbers are ready in your MEG profile.`);
  await audit(sql, actorId, "assign_boxes", "booking", String(bookingId), reference);
}

function partyOk(party: SaveShipmentInput["sender"], label: string) {
  if (party.name.length < 2) throw new Error(`${label} name is required.`);
  if (party.line1.length < 4) throw new Error(`${label} street address is required.`);
  if (party.city.length < 2 || party.state.length < 2) throw new Error(`${label} city and state are required.`);
  normalizePhone(party.phone);
}

function parseSave(input: unknown): SaveShipmentInput {
  if (!input || typeof input !== "object") throw new Error("Invalid shipment.");
  const raw = input as Record<string, unknown>;
  const mode = raw.mode;
  if (mode !== "air" && mode !== "sea" && mode !== "worldwide") throw new Error("Choose air, sea, or worldwide.");
  const service = raw.service === "warehouse" ? "warehouse" : "door_to_door";
  const party = (value: unknown): SaveShipmentInput["sender"] => {
    const p = (value ?? {}) as Record<string, unknown>;
    return {
      name: text(p.name, 120),
      phone: text(p.phone, 30),
      line1: text(p.line1, 180),
      city: text(p.city, 80),
      state: text(p.state, 80),
      postal: text(p.postal, 20),
      country: text(p.country, 80),
    };
  };
  const itemsRaw = Array.isArray(raw.items) ? raw.items : [];
  const items = itemsRaw.slice(0, 30).map((item) => {
    const row = item as Record<string, unknown>;
    return {
      description: text(row.description, 160),
      quantity: Math.min(999, Math.max(0, Math.round(num(row.quantity) ?? 0))),
      declaredValueNgn: Math.min(100_000_000, Math.max(0, Math.round(num(row.declaredValueNgn) ?? 0))),
      purpose: text(row.purpose, 80),
    };
  });
  return {
    id: raw.id == null ? undefined : Number(raw.id),
    mode,
    service,
    purpose: text(raw.purpose, 160),
    destinationCountry: text(raw.destinationCountry, 80),
    sender: party(raw.sender),
    recipient: party(raw.recipient),
    items,
    estimatedPieces: num(raw.estimatedPieces),
    estimatedWeightKg: num(raw.estimatedWeightKg),
    estimatedCbm: num(raw.estimatedCbm),
    submit: Boolean(raw.submit),
  };
}

async function writeShipment(sql: Sql, userId: string, input: SaveShipmentInput): Promise<number> {
  const me = await requireActive(sql, userId);
  if (input.submit && !me.contactConfirmed) {
    throw new Error("Confirm your email and phone on the account page before submitting a booking.");
  }
  const openKey = input.mode === "air" ? "air_open" : input.mode === "sea" ? "sea_open" : "worldwide_open";
  if (input.submit && !(await flag(sql, openKey))) {
    throw new Error("That service is paused. Check the notice on the homepage.");
  }
  let current: BookingRow | null = null;
  if (input.id) {
    current = await bookingById(sql, input.id);
    if (current.user_id !== userId) throw new Error("Shipment not found.");
    if (current.status !== "draft") throw new Error("Only a draft can be edited.");
  }
  if (input.submit) {
    if (!input.items.length || input.items.some((item) => item.description.length < 2 || item.quantity < 1)) {
      throw new Error("Add every item with a description and a quantity.");
    }
    if (!input.purpose) throw new Error("Say what the shipment is for.");
    partyOk(input.sender, "Sender");
    partyOk(input.recipient, "Recipient");
    if ((input.mode === "air" || input.mode === "sea") && input.sender.country !== "Nigeria") {
      throw new Error("Air and sea intake on this lane starts with a Nigeria sender address.");
    }
    if (input.mode === "air" && input.destinationCountry !== "United States") {
      throw new Error("Air freight in this release is Nigeria to the United States. Use worldwide for other countries.");
    }
    if (input.recipient.country !== input.destinationCountry) {
      throw new Error("Recipient country should match the destination.");
    }
    if (input.mode === "sea" && (input.estimatedWeightKg == null || input.estimatedCbm == null)) {
      throw new Error("Sea freight needs an estimated weight and volume.");
    }
  }
  const classed = [];
  for (const item of input.items.filter((item) => item.description)) {
    const result = await classifyText(sql, item.description);
    classed.push({ ...item, ...result });
  }
  if (input.submit && classed.some((item) => item.classification === "prohibited")) {
    throw new Error("A prohibited item is on this list. Remove it before submitting. The draft was left unchanged.");
  }
  const bands = await loadBands(sql);
  const destination = input.mode === "worldwide" ? input.destinationCountry : "United States";
  let quote: number | null = null;
  let duties: string | null = null;
  let snapshot: string | null = null;
  const estimateKg = input.estimatedWeightKg ?? 0;
  const estimateCbm = input.estimatedCbm ?? 0;
  if (estimateKg > 0 || estimateCbm > 0) {
    const measure = input.mode === "sea" ? Math.max(estimateKg / 1000, estimateCbm) : estimateKg;
    const band = pickBand(bands, input.mode, destination || "United States", input.service, Math.max(measure, 0));
    if (band) {
      const priced = priceFrom(band, estimateKg, 0, estimateCbm);
      quote = priced.amount;
      duties = band.duties_note;
      snapshot = priced.snapshot;
    }
  }
  const flagged = classed.some((item) => item.classification === "restricted" || item.classification === "unknown");
  let status = "draft";
  if (input.submit) {
    status = input.mode === "worldwide" && quote == null ? "quote_requested" : "booked";
  }
  const compliance = input.submit ? (flagged ? "hold" : "not_required") : "pending";
  let deadline: string | null = null;
  if (input.submit && input.mode === "air") {
    const when = new Date();
    when.setUTCDate(when.getUTCDate() + 3);
    const label = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(when);
    deadline = `${label}, by 15:00 at MEG Lagos Intake`;
  }
  if (input.submit && input.mode === "sea") {
    const vessels = await sql.query<{ cutoff: string; code: string }>(
      `select cutoff, code from vessel_schedules where status = 'published' order by id limit 1`,
    );
    deadline = vessels[0]
      ? `Cargo cutoff ${vessels[0].cutoff} (${vessels[0].code})`
      : "See the published sea schedule";
  }
  if (input.submit && input.mode === "worldwide") deadline = "Drop-off opens after MEG confirms the quote.";
  const door = input.service === "door_to_door";
  const senderPhone = input.sender.phone ? normalizePhone(input.sender.phone) : "";
  const recipientPhone = input.recipient.phone ? normalizePhone(input.recipient.phone) : "";
  let id = current?.id ?? 0;
  if (!current) {
    const inserted = await sql.query<{ id: number }>(
      `insert into bookings (
        user_id, mode, status, purpose, destination_country, service, door_to_door,
        sender_name, sender_phone, sender_line1, sender_city, sender_state, sender_country,
        recipient_name, recipient_phone, recipient_line1, recipient_city, recipient_state, recipient_postal, recipient_country,
        estimated_pieces, estimated_weight_kg, estimated_cbm, quote_ngn, rate_snapshot, compliance_status, dropoff_deadline, duties_note
      ) values (
        $1,$2,$3,$4,$5,$6,$7,
        $8,$9,$10,$11,$12,$13,
        $14,$15,$16,$17,$18,$19,$20,
        $21,$22,$23,$24,$25,$26,$27,$28
      ) returning id`,
      [
        userId,
        input.mode,
        status,
        input.purpose,
        input.destinationCountry || destination,
        input.service,
        door,
        input.sender.name,
        senderPhone,
        input.sender.line1,
        input.sender.city,
        input.sender.state,
        input.sender.country || "Nigeria",
        input.recipient.name,
        recipientPhone,
        input.recipient.line1,
        input.recipient.city,
        input.recipient.state,
        input.recipient.postal,
        input.recipient.country,
        input.estimatedPieces,
        input.estimatedWeightKg,
        input.estimatedCbm,
        quote,
        snapshot,
        compliance,
        deadline,
        duties,
      ],
    );
    id = inserted[0].id;
  } else {
    await sql.query(
      `update bookings set mode=$2, status=$3, purpose=$4, destination_country=$5, service=$6, door_to_door=$7,
        sender_name=$8, sender_phone=$9, sender_line1=$10, sender_city=$11, sender_state=$12, sender_country=$13,
        recipient_name=$14, recipient_phone=$15, recipient_line1=$16, recipient_city=$17, recipient_state=$18, recipient_postal=$19, recipient_country=$20,
        estimated_pieces=$21, estimated_weight_kg=$22, estimated_cbm=$23, quote_ngn=$24, rate_snapshot=$25, compliance_status=$26,
        dropoff_deadline=$27, duties_note=$28, updated_at=now()
       where id=$1 and user_id=$29 and status='draft'`,
      [
        id,
        input.mode,
        status,
        input.purpose,
        input.destinationCountry || destination,
        input.service,
        door,
        input.sender.name,
        senderPhone,
        input.sender.line1,
        input.sender.city,
        input.sender.state,
        input.sender.country || "Nigeria",
        input.recipient.name,
        recipientPhone,
        input.recipient.line1,
        input.recipient.city,
        input.recipient.state,
        input.recipient.postal,
        input.recipient.country,
        input.estimatedPieces,
        input.estimatedWeightKg,
        input.estimatedCbm,
        quote,
        snapshot,
        compliance,
        deadline,
        duties,
        userId,
      ],
    );
    await sql.query(`delete from shipment_items where booking_id = $1`, [id]);
  }
  for (const item of classed) {
    await sql.query(
      `insert into shipment_items (booking_id, description, quantity, declared_value_ngn, purpose, classification, classification_reason, next_action, matched_keyword)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        item.description,
        item.quantity,
        item.declaredValueNgn,
        item.purpose || input.purpose,
        item.classification,
        item.reason,
        item.nextAction,
        item.matchedKeyword,
      ],
    );
  }
  if (input.submit) {
    const year = new Date().getUTCFullYear();
    const prefix = input.mode === "air" ? "AIR" : input.mode === "sea" ? "SEA" : "WW";
    const n = await nextCounter(sql, `${prefix}_${year}`);
    const reference = `MEG-${prefix}-${year}-${pad(n, 6)}`;
    await sql.query(`update bookings set reference = $2, updated_at = now() where id = $1 and reference is null`, [
      id,
      reference,
    ]);
    await addEvent(
      sql,
      id,
      "booked",
      "Booking confirmed",
      "Lagos",
      input.mode === "air"
        ? "Bring the cargo to Isolo with this reference. Final freight is calculated after weighing."
        : "Reference issued. MEG will confirm the next operational step.",
      userId,
    );
    const holdNote = flagged ? " A compliance hold is open on restricted or unknown items." : "";
    await notify(sql, userId, id, `${reference} is booked.${holdNote}`);
    await audit(sql, userId, "submit_booking", "booking", String(id), reference);
  }
  return id;
}

export const getCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<Catalog> => {
  const sql = await getSql();
  const [notices, dropoffs, rates, countries, vessels, farms] = await Promise.all([
    sql.query<{ id: number; title: string; body: string }>(
      `select id, title, body from notices where active = true order by id desc`,
    ),
    sql.query<{ id: number; name: string; address: string; hours: string; cutoff_note: string }>(
      `select id, name, address, hours, cutoff_note from dropoff_sites where active = true order by id`,
    ),
    sql.query<Band>(
      `select id, mode, destination, service, min_kg, max_kg, price_ngn, min_charge_ngn, unit, duties_note
       from rate_bands where active = true order by mode, destination, min_kg`,
    ),
    sql.query<{
      code: string;
      name: string;
      region: string;
      air_from_ng: boolean;
      worldwide: boolean;
      docs_note: string;
    }>(`select code, name, region, air_from_ng, worldwide, docs_note from service_countries order by name`),
    sql.query<{ id: number; code: string; vessel: string; cutoff: string; etd: string; eta: string; status: string }>(
      `select id, code, vessel, cutoff, etd, eta, status from vessel_schedules order by id`,
    ),
    sql.query<{ id: number; name: string; category: string; unit: string; note: string }>(
      `select id, name, category, unit, note from farm_products where available = true order by category, name`,
    ),
  ]);
  return {
    notices: notices,
    dropoffs: dropoffs.map((site) => ({
      id: site.id,
      name: site.name,
      address: site.address,
      hours: site.hours,
      cutoffNote: site.cutoff_note,
    })),
    rates: rates.map((band) => ({
      id: band.id,
      mode: band.mode,
      destination: band.destination,
      service: band.service,
      minKg: Number(band.min_kg),
      maxKg: band.max_kg == null ? null : Number(band.max_kg),
      priceNgn: Number(band.price_ngn),
      minChargeNgn: Number(band.min_charge_ngn),
      unit: band.unit,
      dutiesNote: band.duties_note,
    })),
    countries: countries.map((country) => ({
      code: country.code,
      name: country.name,
      region: country.region,
      airFromNg: country.air_from_ng,
      worldwide: country.worldwide,
      docsNote: country.docs_note,
    })),
    vessels,
    farms,
    flags: {
      airOpen: await flag(sql, "air_open"),
      seaOpen: await flag(sql, "sea_open"),
      worldwideOpen: await flag(sql, "worldwide_open"),
    },
  };
});

export const checkItem = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { query?: string };
    const query = text(raw.query, 160);
    if (query.length < 2) throw new Error("Type at least two letters.");
    return { query };
  })
  .handler(async ({ data }): Promise<CheckResult> => {
    const sql = await getSql();
    const result = await classifyText(sql, data.query);
    return { query: data.query, ...result };
  });

export const trackShipment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { query?: string };
    const query = text(raw.query, 40).toUpperCase();
    if (query.length < 4) throw new Error("Enter a booking reference or box number.");
    return { query };
  })
  .handler(async ({ data }): Promise<PublicTrack> => {
    const sql = await getSql();
    let row = (
      await sql.query<BookingRow>(`select * from bookings where upper(reference) = $1`, [data.query])
    )[0];
    if (!row) {
      const piece = await sql.query<{ booking_id: number }>(
        `select booking_id from pieces where upper(box_id) = $1`,
        [data.query],
      );
      if (piece[0]) row = await bookingById(sql, piece[0].booking_id);
    }
    if (!row || row.status === "draft" || !row.reference) return { found: false };
    const events = await sql.query<{
      id: number;
      status: string;
      label: string;
      location: string;
      note: string;
      created_at: unknown;
    }>(
      `select id, status, label, location, note, created_at from shipment_events
       where booking_id = $1 and public_visible = true order by created_at, id`,
      [row.id],
    );
    const pieces = await sql.query<{ box_id: string; weight_kg: number }>(
      `select box_id, weight_kg from pieces where booking_id = $1 and box_id is not null order by piece_index`,
      [row.id],
    );
    return {
      found: true,
      reference: row.reference,
      mode: row.mode,
      status: row.status,
      destinationCountry: row.destination_country,
      destinationCity: row.recipient_city,
      payment: row.payment_status === "verified" ? "Payment confirmed" : "Payment not confirmed",
      boxes: pieces.map((piece) => ({ boxId: piece.box_id, weightKg: Number(piece.weight_kg) })),
      events: events.map((event) => ({
        id: event.id,
        status: event.status,
        label: event.label,
        location: event.location,
        note: event.note,
        createdAt: iso(event.created_at),
      })),
      delivered: row.status === "delivered",
    };
  });

export const getMe = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Me> => {
    const sql = await getSql();
    return ensureProfile(sql, context.userId);
  });

export const saveContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      fullName: text(raw.fullName, 120),
      phone: text(raw.phone, 30),
      notifyEmail: Boolean(raw.notifyEmail),
      notifySms: Boolean(raw.notifySms),
      confirm: Boolean(raw.confirm),
    };
  })
  .handler(async ({ context, data }): Promise<Me> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (data.fullName.length < 2) throw new Error("Enter the name MEG should use.");
    const phone = normalizePhone(data.phone);
    const confirmed = data.confirm && phone.length > 0;
    await sql.query(
      `update profiles set full_name=$2, phone=$3, notify_email=$4, notify_sms=$5, contact_confirmed=$6 where user_id=$1`,
      [context.userId, data.fullName, phone, data.notifyEmail, data.notifySms, confirmed],
    );
    await audit(
      sql,
      context.userId,
      "update_contact",
      "profile",
      context.userId,
      confirmed ? "Contact confirmed" : "Contact saved",
    );
    return { ...me, fullName: data.fullName, phone, notifyEmail: data.notifyEmail, notifySms: data.notifySms, contactConfirmed: confirmed };
  });

export const listAddresses = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AddressRow[]> => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const rows = await sql.query<{
      id: number;
      label: string;
      kind: "sender" | "recipient";
      name: string;
      phone: string;
      line1: string;
      city: string;
      state: string;
      postal: string;
      country: string;
    }>(
      `select id, label, kind, name, phone, line1, city, state, postal, country from addresses where user_id = $1 order by id desc`,
      [context.userId],
    );
    return rows;
  });

export const saveAddress = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const kind = raw.kind === "recipient" ? "recipient" : "sender";
    return {
      id: raw.id == null || raw.id === "" ? null : Number(raw.id),
      label: text(raw.label, 40),
      kind,
      name: text(raw.name, 120),
      phone: text(raw.phone, 30),
      line1: text(raw.line1, 180),
      city: text(raw.city, 80),
      state: text(raw.state, 80),
      postal: text(raw.postal, 20),
      country: text(raw.country, 80),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId);
    if (!data.label || data.name.length < 2 || data.line1.length < 4) throw new Error("Label, name, and street are required.");
    const phone = normalizePhone(data.phone);
    if (data.id) {
      const updated = await sql.query(
        `update addresses set label=$3, kind=$4, name=$5, phone=$6, line1=$7, city=$8, state=$9, postal=$10, country=$11
         where id=$1 and user_id=$2 returning id`,
        [data.id, context.userId, data.label, data.kind, data.name, phone, data.line1, data.city, data.state, data.postal, data.country],
      );
      if (!updated[0]) throw new Error("Address not found.");
      await audit(sql, context.userId, "update_address", "address", String(data.id), data.label);
      return { id: data.id };
    }
    const inserted = await sql.query<{ id: number }>(
      `insert into addresses (user_id, label, kind, name, phone, line1, city, state, postal, country)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [context.userId, data.label, data.kind, data.name, phone, data.line1, data.city, data.state, data.postal, data.country],
    );
    return { id: inserted[0].id };
  });

export const deleteAddress = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: number })?.id);
    if (!Number.isInteger(id)) throw new Error("Address not found.");
    return { id };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql.query(`delete from addresses where id = $1 and user_id = $2`, [data.id, context.userId]);
    return { ok: true };
  });

async function listForUser(sql: Sql, userId: string): Promise<ShipmentSummary[]> {
  const rows = await sql.query<BookingRow>(
    `select * from bookings where user_id = $1 order by updated_at desc limit 100`,
    [userId],
  );
  const boxes = await boxIdsFor(
    sql,
    rows.map((row) => row.id),
  );
  return rows.map((row) => summaryOf(row, boxes.get(row.id) ?? []));
}

export const listShipments = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    return listForUser(sql, context.userId);
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NotificationRow[]> => {
    const sql = await getSql();
    const rows = await sql.query<{ id: number; message: string; channel: string; created_at: unknown; booking_id: number | null }>(
      `select id, message, channel, created_at, booking_id from notifications where user_id = $1 order by id desc limit 20`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      message: row.message,
      channel: row.channel,
      createdAt: iso(row.created_at),
      bookingId: row.booking_id,
    }));
  });

export const getShipment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: number })?.id);
    if (!Number.isInteger(id) || id < 1) throw new Error("Shipment not found.");
    return { id };
  })
  .handler(async ({ context, data }): Promise<Shipment> => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const row = await bookingById(sql, data.id);
    if (row.user_id !== context.userId) throw new Error("Shipment not found.");
    return bundle(sql, row, undefined, true);
  });

export const saveShipment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseSave(input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const id = await writeShipment(sql, context.userId, data);
    return { id };
  });

export const createSample = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (!me.contactConfirmed) throw new Error("Confirm your phone on the account page first.");
    const existing = await sql.query(`select id from bookings where user_id = $1 limit 1`, [context.userId]);
    if (existing[0]) throw new Error("A shipment is already on this account.");
    const id = await writeShipment(sql, context.userId, {
      mode: "air",
      service: "door_to_door",
      purpose: "Personal effects",
      destinationCountry: "United States",
      sender: {
        name: me.fullName,
        phone: me.phone || "+2348012345678",
        line1: "22 Bode Thomas Street",
        city: "Surulere",
        state: "Lagos",
        postal: "",
        country: "Nigeria",
      },
      recipient: {
        name: "Amina Cole",
        phone: "+17135550190",
        line1: "418 Westheimer Road",
        city: "Houston",
        state: "Texas",
        postal: "77006",
        country: "United States",
      },
      items: [
        { description: "Ankara dresses", quantity: 4, declaredValueNgn: 80000, purpose: "Personal effects" },
        { description: "Dried stockfish", quantity: 2, declaredValueNgn: 25000, purpose: "Personal effects" },
      ],
      estimatedPieces: 1,
      estimatedWeightKg: 8,
      estimatedCbm: null,
      submit: true,
    });
    return { id };
  });

export const recordPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const method = raw.method === "card" || raw.method === "cash" ? raw.method : "transfer";
    return {
      id: Number(raw.id),
      method,
      reference: text(raw.reference, 60),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId);
    const row = await bookingById(sql, data.id);
    if (row.user_id !== context.userId) throw new Error("Shipment not found.");
    if (num(row.charge_ngn) == null) throw new Error("The confirmed charge appears after intake weighs the cargo.");
    if (row.payment_status === "verified") throw new Error("This shipment is already paid.");
    if (data.reference.length < 4) throw new Error("Enter the transfer or till reference.");
    const pending = await sql.query(
      `select id from payments where booking_id = $1 and status = 'pending'`,
      [row.id],
    );
    if (pending[0]) throw new Error("A payment is already waiting for finance to confirm it.");
    const invoice = await sql.query<{ id: number }>(`select id from invoices where booking_id = $1`, [row.id]);
    if (!invoice[0]) throw new Error("Invoice is not ready yet.");
    await sql.query(
      `insert into payments (invoice_id, booking_id, user_id, amount_ngn, method, reference, status) values ($1,$2,$3,$4,$5,$6,'pending')`,
      [invoice[0].id, row.id, context.userId, row.charge_ngn, data.method, data.reference],
    );
    await sql.query(`update bookings set payment_status = 'pending', updated_at = now() where id = $1`, [row.id]);
    await audit(sql, context.userId, "payment_submitted", "booking", String(row.id), data.reference);
    await notify(sql, context.userId, row.id, `${row.reference}: payment ${data.reference} is waiting for finance.`);
    return { ok: true };
  });

export const listFarmMine = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FarmRequest[]> => {
    const sql = await getSql();
    await ensureProfile(sql, context.userId);
    const rows = await sql.query<{
      id: number;
      product_name: string;
      category: string;
      quantity: string;
      grade: string;
      packaging: string;
      delivery_country: string;
      status: string;
      quote_ngn: number | null;
      quote_note: string;
      supplier_name: string;
      eligibility_note: string;
      created_at: unknown;
    }>(
      `select id, product_name, category, quantity, grade, packaging, delivery_country, status, quote_ngn, quote_note, supplier_name, eligibility_note, created_at
       from farm_requests where user_id = $1 order by id desc`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      productName: row.product_name,
      category: row.category,
      quantity: row.quantity,
      grade: row.grade,
      packaging: row.packaging,
      deliveryCountry: row.delivery_country,
      status: row.status,
      quoteNgn: num(row.quote_ngn),
      quoteNote: row.quote_note,
      supplierName: row.supplier_name,
      eligibilityNote: row.eligibility_note,
      createdAt: iso(row.created_at),
    }));
  });

export const createFarmRequest = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      productName: text(raw.productName, 120),
      category: text(raw.category, 60),
      quantity: text(raw.quantity, 40),
      grade: text(raw.grade, 40),
      packaging: text(raw.packaging, 60),
      deliveryCountry: text(raw.deliveryCountry, 80),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (!me.contactConfirmed) throw new Error("Confirm your contact details first.");
    if (data.productName.length < 2 || !data.quantity || !data.deliveryCountry) {
      throw new Error("Product, quantity, and delivery country are required.");
    }
    const check = await classifyText(sql, data.productName);
    if (check.classification === "prohibited") {
      throw new Error("That product is prohibited and cannot be sourced.");
    }
    const inserted = await sql.query<{ id: number }>(
      `insert into farm_requests (user_id, product_name, category, quantity, grade, packaging, delivery_country)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [context.userId, data.productName, data.category, data.quantity, data.grade, data.packaging, data.deliveryCountry],
    );
    return { id: inserted[0].id };
  });

export const decideFarmQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { id?: number; accept?: boolean };
    return { id: Number(raw.id), accept: Boolean(raw.accept) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId);
    const rows = await sql.query<{ status: string; quote_ngn: number | null }>(
      `select status, quote_ngn from farm_requests where id = $1 and user_id = $2`,
      [data.id, context.userId],
    );
    if (!rows[0]) throw new Error("Request not found.");
    if (rows[0].status !== "quoted") throw new Error("There is no quote to answer yet.");
    await sql.query(
      `update farm_requests set status = $2, updated_at = now() where id = $1 and user_id = $3`,
      [data.id, data.accept ? "approved" : "declined", context.userId],
    );
    return { ok: true };
  });

async function requireCap(sql: Sql, userId: string, cap: keyof Caps, place: "nigeria" | "usa" | "any" = "any") {
  const me = await requireActive(sql, userId);
  assertCap(me, cap);
  assertPlace(me, place);
  return me;
}

export const opsOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "ops");
    const rows = await sql.query<BookingRow & { full_name: string }>(
      `select b.*, p.full_name from bookings b join profiles p on p.user_id = b.user_id
       where b.status <> 'draft' order by b.updated_at desc limit 80`,
    );
    const boxes = await boxIdsFor(
      sql,
      rows.map((row) => row.id),
    );
    const cases = await sql.query<{ n: number }>(
      `select count(*)::int as n from support_cases where status = 'open'`,
    );
    const items = rows.map((row) => summaryOf(row, boxes.get(row.id) ?? [], row.full_name));
    return {
      items,
      openCases: cases[0]?.n ?? 0,
      counts: {
        intake: items.filter((item) => item.status === "booked" || item.status === "quote_requested").length,
        compliance: items.filter((item) => item.complianceStatus === "hold" && item.status !== "rejected").length,
        finance: items.filter(
          (item) => item.chargeNgn != null && (item.paymentStatus === "unpaid" || item.paymentStatus === "pending"),
        ).length,
        transit: items.filter((item) =>
          ["accepted", "in_transit", "clearance", "out_for_delivery"].includes(item.status),
        ).length,
      },
    };
  });

export const opsSearch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ query: text((input as { query?: string })?.query, 60) }))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "ops");
    const q = `%${data.query.replace(/[%_]/g, "")}%`;
    const rows = await sql.query<BookingRow & { full_name: string }>(
      `select b.*, p.full_name from bookings b join profiles p on p.user_id = b.user_id
       where b.reference ilike $1 or p.full_name ilike $1 or b.sender_name ilike $1 or b.sender_phone ilike $1 or b.recipient_phone ilike $1
          or exists (select 1 from pieces z where z.booking_id = b.id and z.box_id ilike $1)
       order by b.updated_at desc limit 25`,
      [q],
    );
    const boxes = await boxIdsFor(
      sql,
      rows.map((row) => row.id),
    );
    return rows.map((row) => summaryOf(row, boxes.get(row.id) ?? [], row.full_name));
  });

export const opsGetJob = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ id: Number((input as { id?: number })?.id) }))
  .handler(async ({ context, data }): Promise<Shipment> => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "ops");
    const row = await bookingById(sql, data.id);
    const names = await sql.query<{ full_name: string }>(`select full_name from profiles where user_id = $1`, [
      row.user_id,
    ]);
    const shipment = await bundle(sql, row, names[0]?.full_name, true);
    const internal = await sql.query<{
      id: number;
      status: string;
      label: string;
      location: string;
      note: string;
      created_at: unknown;
      public_visible: boolean;
    }>(
      `select id, status, label, location, note, created_at, public_visible from shipment_events where booking_id = $1 order by created_at, id`,
      [row.id],
    );
    shipment.events = internal.map((event) => ({
      id: event.id,
      status: event.status,
      label: event.public_visible ? event.label : `${event.label} (internal)`,
      location: event.location,
      note: event.note,
      createdAt: iso(event.created_at),
    }));
    return shipment;
  });

export const saveInspection = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const items = Array.isArray(raw.items) ? raw.items : [];
    const pieces = Array.isArray(raw.pieces) ? raw.pieces : [];
    return {
      id: Number(raw.id),
      undeclaredNote: text(raw.undeclaredNote, 400),
      reason: text(raw.reason, 300),
      signOff: Boolean(raw.signOff),
      items: items.slice(0, 40).map((item) => {
        const row = item as Record<string, unknown>;
        const inspection = row.inspectionStatus;
        return {
          id: Number(row.id),
          inspectionStatus:
            inspection === "matched" || inspection === "discrepancy" || inspection === "rejected"
              ? inspection
              : "declared",
          inspectionNotes: text(row.inspectionNotes, 240),
        };
      }),
      pieces: pieces.slice(0, 20).map((piece) => {
        const row = piece as Record<string, unknown>;
        return {
          weightKg: num(row.weightKg) ?? 0,
          lengthCm: num(row.lengthCm) ?? 0,
          widthCm: num(row.widthCm) ?? 0,
          heightCm: num(row.heightCm) ?? 0,
        };
      }),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "intake", "nigeria");
    const row = await bookingById(sql, data.id);
    if (row.status === "draft" || row.status === "rejected" || row.status === "delivered") {
      throw new Error("This shipment cannot be inspected in its current state.");
    }
    const locked = await sql.query(`select id from pieces where booking_id = $1 and box_id is not null limit 1`, [
      row.id,
    ]);
    if (locked[0]) throw new Error("Box numbers are already assigned. Weight is locked.");
    const prior = await sql.query(`select id from pieces where booking_id = $1 limit 1`, [row.id]);
    if (prior[0] && data.reason.length < 8) {
      throw new Error("Give a reason of at least a few words before changing a recorded weight.");
    }
    const filled = data.pieces.filter(
      (piece) => piece.weightKg > 0 || piece.lengthCm > 0 || piece.widthCm > 0 || piece.heightCm > 0,
    );
    for (const piece of filled) {
      if (piece.weightKg <= 0 || piece.lengthCm <= 0 || piece.widthCm <= 0 || piece.heightCm <= 0) {
        throw new Error("Each piece needs a weight and three dimensions, all above zero.");
      }
      if (piece.weightKg > 500) throw new Error("A single piece over 500 kg needs a sea booking review.");
    }
    for (const item of data.items) {
      await sql.query(
        `update shipment_items set inspection_status = $3, inspection_notes = $4 where id = $1 and booking_id = $2`,
        [item.id, row.id, item.inspectionStatus, item.inspectionNotes],
      );
    }
    await sql.query(`delete from pieces where booking_id = $1`, [row.id]);
    let index = 0;
    let actual = 0;
    let volumetric = 0;
    let cbm = 0;
    for (const piece of filled) {
      index += 1;
      actual += piece.weightKg;
      volumetric += (piece.lengthCm * piece.widthCm * piece.heightCm) / 5000;
      cbm += (piece.lengthCm * piece.widthCm * piece.heightCm) / 1_000_000;
      await sql.query(
        `insert into pieces (booking_id, piece_index, weight_kg, length_cm, width_cm, height_cm) values ($1,$2,$3,$4,$5,$6)`,
        [row.id, index, piece.weightKg, piece.lengthCm, piece.widthCm, piece.heightCm],
      );
    }
    const items = await sql.query<{ classification: string; inspection_status: string }>(
      `select classification, inspection_status from shipment_items where booking_id = $1`,
      [row.id],
    );
    let charge: number | null = row.charge_ngn == null ? null : Number(row.charge_ngn);
    let chargeable: number | null = num(row.chargeable_kg);
    let snapshot = row.rate_snapshot;
    let duties = row.duties_note;
    if (index > 0 && row.payment_status !== "verified") {
      const bands = await loadBands(sql);
      const destination = row.mode === "worldwide" ? row.destination_country : "United States";
      const measure = row.mode === "sea" ? Math.max(actual / 1000, cbm) : roundHalf(Math.max(actual, volumetric));
      const band = pickBand(bands, row.mode, destination, row.service, measure);
      if (band) {
        const priced = priceFrom(band, actual, volumetric, cbm);
        charge = priced.amount;
        chargeable = priced.chargeable;
        snapshot = priced.snapshot;
        duties = band.duties_note;
      }
    }
    const active = items.filter((item) => item.inspection_status !== "rejected");
    const problems =
      Boolean(data.undeclaredNote) ||
      active.some(
        (item) =>
          item.classification === "restricted" ||
          item.classification === "unknown" ||
          item.classification === "prohibited" ||
          item.inspection_status === "discrepancy" ||
          item.inspection_status === "declared",
      );
    let compliance = row.compliance_status;
    let status = row.status;
    if (data.signOff) {
      if (!index) throw new Error("Record at least one verified piece before sign-off.");
      if (items.some((item) => item.inspection_status === "declared")) {
        throw new Error("Mark every declared line as matched, a discrepancy, or rejected.");
      }
      if (!active.length) status = "rejected";
      else status = "weighed";
      if (active.some((item) => item.classification === "prohibited")) {
        throw new Error("A prohibited item is still accepted. Reject that line or refuse the booking.");
      }
      compliance = problems ? "hold" : "not_required";
    }
    await sql.query(
      `update bookings set undeclared_note=$2, verified_weight_kg=$3, chargeable_kg=$4, charge_ngn=$5, rate_snapshot=$6,
        duties_note=$7, compliance_status=$8, status=$9, updated_at=now() where id=$1`,
      [row.id, data.undeclaredNote || null, index ? actual : null, chargeable, charge, snapshot, duties, compliance, status],
    );
    if (charge != null && row.payment_status !== "verified") {
      const fresh = await bookingById(sql, row.id);
      await upsertInvoice(sql, fresh, charge, duties || "Duties and taxes are excluded.");
    }
    if (data.signOff) {
      await addEvent(
        sql,
        row.id,
        "weighed",
        status === "rejected" ? "Rejected at intake" : "Weight verified",
        "Isolo, Lagos",
        status === "rejected" ? "Nothing remained to ship." : "Intake compared the goods with the declaration.",
        me.userId,
      );
      await notify(
        sql,
        row.user_id,
        row.id,
        status === "rejected"
          ? `${row.reference} was rejected at intake.`
          : `${row.reference}: verified weight is recorded. The confirmed charge is ready.`,
      );
    }
    if (prior[0]) {
      await audit(sql, me.userId, "weight_changed", "booking", String(row.id), `Pieces ${index}`, data.reason);
    } else {
      await audit(sql, me.userId, "inspection", "booking", String(row.id), data.signOff ? "Signed off" : "Saved");
    }
    await tryAssign(sql, me.userId, row.id);
    return { ok: true };
  });

export const decideCompliance = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const decision = raw.decision === "approved" || raw.decision === "rejected" ? raw.decision : "hold";
    return { id: Number(raw.id), decision, notes: text(raw.notes, 400) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "compliance");
    if (data.notes.length < 4) throw new Error("Write the reason for this decision.");
    const row = await bookingById(sql, data.id);
    await sql.query(
      `insert into compliance_decisions (booking_id, decision, notes, actor_id) values ($1,$2,$3,$4)`,
      [row.id, data.decision, data.notes, me.userId],
    );
    const status = data.decision === "rejected" ? "rejected" : row.status === "draft" ? row.status : row.status;
    await sql.query(
      `update bookings set compliance_status=$2, status=$3, updated_at=now() where id=$1`,
      [row.id, data.decision === "approved" ? "approved" : data.decision, status],
    );
    await addEvent(
      sql,
      row.id,
      "compliance",
      data.decision === "approved" ? "Compliance cleared" : data.decision === "rejected" ? "Compliance rejected" : "Compliance hold",
      "Lagos",
      data.notes,
      me.userId,
      true,
    );
    await audit(sql, me.userId, "compliance", "booking", String(row.id), data.decision, data.notes);
    await notify(sql, row.user_id, row.id, `${row.reference}: compliance is ${data.decision}.`);
    if (data.decision === "approved") await tryAssign(sql, me.userId, row.id);
    return { ok: true };
  });

export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      id: Number(raw.id),
      approve: Boolean(raw.approve),
      reference: text(raw.reference, 60),
      note: text(raw.note, 240),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "finance");
    const row = await bookingById(sql, data.id);
    const payment = (
      await sql.query<{ id: number; reference: string }>(
        `select id, reference from payments where booking_id = $1 and status = 'pending' order by id desc limit 1`,
        [row.id],
      )
    )[0];
    if (!payment && data.approve) throw new Error("There is no payment waiting to be confirmed.");
    if (data.approve) {
      const reference = data.reference || payment.reference;
      await sql.query(
        `update payments set status='verified', reference=$2, verified_by=$3, note=$4 where id=$1`,
        [payment.id, reference, me.userId, data.note],
      );
      await sql.query(`update invoices set status='paid' where booking_id=$1`, [row.id]);
      await sql.query(`update bookings set payment_status='verified', updated_at=now() where id=$1`, [row.id]);
      await addEvent(sql, row.id, "paid", "Payment confirmed", "Lagos", `Reference ${reference}`, me.userId);
      await notify(sql, row.user_id, row.id, `${row.reference}: payment ${reference} is confirmed.`);
      await audit(sql, me.userId, "payment_verified", "booking", String(row.id), reference, data.note);
      await tryAssign(sql, me.userId, row.id);
    } else {
      if (payment) {
        await sql.query(`update payments set status='failed', note=$2, verified_by=$3 where id=$1`, [
          payment.id,
          data.note || "Finance could not match this payment.",
          me.userId,
        ]);
      }
      await sql.query(`update bookings set payment_status='failed', updated_at=now() where id=$1`, [row.id]);
      await notify(sql, row.user_id, row.id, `${row.reference}: the payment was not confirmed. You can submit it again.`);
      await audit(sql, me.userId, "payment_failed", "booking", String(row.id), data.note || "failed");
    }
    return { ok: true };
  });

const EVENT_META: Record<string, { label: string; status: string; place: "nigeria" | "usa" | "any" }> = {
  received_lagos: { label: "Received at Lagos intake", status: "received", place: "nigeria" },
  departed_los: { label: "Departed Lagos", status: "in_transit", place: "nigeria" },
  arrived_us: { label: "Arrived in the United States", status: "in_transit", place: "usa" },
  clearance: { label: "Customs clearance", status: "clearance", place: "usa" },
  out_for_delivery: { label: "Out for doorstep delivery", status: "out_for_delivery", place: "usa" },
  delivered: { label: "Delivered", status: "delivered", place: "usa" },
  held: { label: "Held", status: "exception", place: "any" },
  sea_departed: { label: "Vessel departed", status: "in_transit", place: "nigeria" },
  sea_arrived: { label: "Vessel arrived", status: "in_transit", place: "usa" },
};

export const addTrackingEvent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      id: Number(raw.id),
      eventId: text(raw.eventId, 40),
      location: text(raw.location, 80),
      note: text(raw.note, 300),
      receiverName: text(raw.receiverName, 120),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const meta = EVENT_META[data.eventId];
    if (!meta) throw new Error("Choose a status from the list.");
    const me = await requireCap(sql, context.userId, "status", meta.place);
    const row = await bookingById(sql, data.id);
    if (row.status === "draft" || row.status === "rejected") throw new Error("This shipment is not in transit.");
    if (data.eventId === "delivered" && data.receiverName.length < 2) {
      throw new Error("Record who received the shipment.");
    }
    const location = data.location || TRACKING_EVENTS.find((event) => event.id === data.eventId)?.location || "In network";
    await addEvent(sql, row.id, data.eventId, meta.label, location, data.note, me.userId);
    await sql.query(`update bookings set status=$2, updated_at=now() where id=$1`, [row.id, meta.status]);
    if (data.eventId === "delivered") {
      await sql.query(
        `insert into delivery_records (booking_id, receiver_name, note, actor_id) values ($1,$2,$3,$4)
         on conflict (booking_id) do update set receiver_name=excluded.receiver_name, note=excluded.note, actor_id=excluded.actor_id, delivered_at=now()`,
        [row.id, data.receiverName, data.note, me.userId],
      );
    }
    await notify(sql, row.user_id, row.id, `${row.reference}: ${meta.label}${location ? ` · ${location}` : ""}.`);
    if ((data.eventId === "out_for_delivery" || data.eventId === "delivered") && row.recipient_phone) {
      await sql.query(
        `insert into notifications (user_id, booking_id, recipient_phone, channel, message) values (null,$1,$2,'sms_queue',$3)`,
        [row.id, row.recipient_phone, `${row.reference}: ${meta.label}.`],
      );
      await addEvent(
        sql,
        row.id,
        "recipient_notice",
        "Recipient notice queued",
        location,
        "A delivery notice was queued to the recipient phone on file. The number is not shown here.",
        me.userId,
      );
    }
    await audit(sql, me.userId, "status", "booking", String(row.id), meta.label);
    return { ok: true };
  });

export const flagCase = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const kind = raw.kind === "missing" || raw.kind === "damaged" ? raw.kind : "delayed";
    return { id: Number(raw.id), kind, note: text(raw.note, 400) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "support");
    if (data.note.length < 4) throw new Error("Describe the exception.");
    const row = await bookingById(sql, data.id);
    await sql.query(
      `insert into support_cases (booking_id, kind, note, actor_id) values ($1,$2,$3,$4)`,
      [row.id, data.kind, data.note, me.userId],
    );
    if (data.kind === "missing") {
      await sql.query(`update bookings set status='exception', updated_at=now() where id=$1`, [row.id]);
    }
    await audit(sql, me.userId, "exception", "booking", String(row.id), data.kind, data.note);
    await notify(sql, row.user_id, row.id, `${row.reference}: MEG opened a ${data.kind} case.`);
    return { ok: true };
  });

export const resolveCase = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ id: Number((input as { id?: number })?.id) }))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "support");
    await sql.query(
      `update support_cases set status='resolved', resolved_at=now() where id=$1 and status='open'`,
      [data.id],
    );
    await audit(sql, me.userId, "resolve_case", "case", String(data.id), "resolved");
    return { ok: true };
  });

export const financeDesk = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "finance");
    const pending = await sql.query<{
      booking_id: number;
      reference: string | null;
      amount_ngn: number;
      method: string;
      pay_ref: string;
      customer: string;
      created_at: unknown;
    }>(
      `select p.booking_id, b.reference, p.amount_ngn, p.method, p.reference as pay_ref, pr.full_name as customer, p.created_at
       from payments p
       join bookings b on b.id = p.booking_id
       join profiles pr on pr.user_id = b.user_id
       where p.status = 'pending' order by p.id`,
    );
    const unpaid = await sql.query<{ id: number; reference: string | null; amount_ngn: number; full_name: string }>(
      `select b.id, b.reference, i.amount_ngn, p.full_name
       from invoices i join bookings b on b.id = i.booking_id join profiles p on p.user_id = b.user_id
       where i.status = 'issued' and b.payment_status <> 'verified' order by i.id desc limit 40`,
    );
    const today = await sql.query<{ total: number; n: number }>(
      `select coalesce(sum(amount_ngn),0)::float8 as total, count(*)::int as n
       from payments where status = 'verified' and created_at::date = current_date`,
    );
    return {
      pending: pending.map((row) => ({
        bookingId: row.booking_id,
        reference: row.reference,
        amountNgn: Number(row.amount_ngn),
        method: row.method,
        payRef: row.pay_ref,
        customer: row.customer,
        createdAt: iso(row.created_at),
      })),
      unpaid: unpaid.map((row) => ({
        id: row.id,
        reference: row.reference,
        amountNgn: Number(row.amount_ngn),
        customer: row.full_name,
      })),
      todayTotal: Number(today[0]?.total ?? 0),
      todayCount: today[0]?.n ?? 0,
    };
  });

export const adminBoard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      mode: text(raw.mode, 20),
      status: text(raw.status, 40),
      country: text(raw.country, 80),
      query: text(raw.query, 60),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (!me.caps.ops) throw new Error("Your role cannot perform that action.");
    const rows = await sql.query<BookingRow & { full_name: string }>(
      `select b.*, p.full_name from bookings b join profiles p on p.user_id = b.user_id
       where ($1 = '' or b.mode = $1)
         and ($2 = '' or b.status = $2)
         and ($3 = '' or b.destination_country = $3)
         and ($4 = '' or b.reference ilike $4 or p.full_name ilike $4)
       order by b.created_at desc limit 200`,
      [data.mode, data.status, data.country, data.query ? `%${data.query.replace(/[%_]/g, "")}%` : ""],
    );
    const boxes = await boxIdsFor(
      sql,
      rows.map((row) => row.id),
    );
    const weight = rows.reduce((sum, row) => sum + (num(row.verified_weight_kg) ?? 0), 0);
    return {
      weightKg: Math.round(weight * 100) / 100,
      packages: [...boxes.values()].reduce((sum, list) => sum + list.length, 0),
      items: rows.map((row) => summaryOf(row, boxes.get(row.id) ?? [], row.full_name)),
    };
  });

export const listRules = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "rules");
    return sql.query<{
      id: number;
      keyword: string;
      classification: string;
      reason: string;
      next_action: string;
      active: boolean;
    }>(`select id, keyword, classification, reason, next_action, active from restriction_rules order by classification, keyword`);
  });

export const saveRule = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const classification = text(raw.classification, 20);
    return {
      id: raw.id == null || raw.id === "" ? null : Number(raw.id),
      keyword: text(raw.keyword, 60).toLowerCase(),
      classification,
      reason: text(raw.reason, 300),
      nextAction: text(raw.nextAction, 240),
      active: raw.active !== false,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "rules");
    if (!["allowed", "restricted", "prohibited", "unknown"].includes(data.classification)) {
      throw new Error("Classification must be allowed, restricted, prohibited, or unknown.");
    }
    if (data.keyword.length < 3 || data.reason.length < 4) throw new Error("Keyword and reason are required.");
    if (data.id) {
      await sql.query(
        `update restriction_rules set keyword=$2, classification=$3, reason=$4, next_action=$5, active=$6 where id=$1`,
        [data.id, data.keyword, data.classification, data.reason, data.nextAction, data.active],
      );
    } else {
      await sql.query(
        `insert into restriction_rules (keyword, classification, reason, next_action, active) values ($1,$2,$3,$4,$5)`,
        [data.keyword, data.classification, data.reason, data.nextAction, data.active],
      );
    }
    await audit(sql, me.userId, "save_rule", "rule", data.keyword, data.classification);
    return { ok: true };
  });

export const listRatesAdmin = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "rates");
    const all = await sql.query<Band & { active: boolean }>(
      `select id, mode, destination, service, min_kg, max_kg, price_ngn, min_charge_ngn, unit, duties_note, active from rate_bands order by id`,
    );
    return all.map((band) => ({
      id: band.id,
      mode: band.mode,
      destination: band.destination,
      service: band.service,
      minKg: Number(band.min_kg),
      maxKg: band.max_kg == null ? null : Number(band.max_kg),
      priceNgn: Number(band.price_ngn),
      minChargeNgn: Number(band.min_charge_ngn),
      unit: band.unit,
      dutiesNote: band.duties_note,
      active: band.active,
    }));
  });

export const saveRate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      id: raw.id == null || raw.id === "" ? null : Number(raw.id),
      mode: text(raw.mode, 20),
      destination: text(raw.destination, 80),
      service: raw.service === "warehouse" ? "warehouse" : "door_to_door",
      minKg: num(raw.minKg) ?? 0,
      maxKg: raw.maxKg === "" || raw.maxKg == null ? null : num(raw.maxKg),
      priceNgn: num(raw.priceNgn) ?? 0,
      minChargeNgn: num(raw.minChargeNgn) ?? 0,
      unit: raw.unit === "revenue_ton" ? "revenue_ton" : "kg",
      dutiesNote: text(raw.dutiesNote, 300),
      active: raw.active !== false,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "rates");
    if (!data.mode || !data.destination || data.priceNgn <= 0) throw new Error("Mode, destination, and price are required.");
    if (data.id) {
      await sql.query(
        `update rate_bands set mode=$2, destination=$3, service=$4, min_kg=$5, max_kg=$6, price_ngn=$7, min_charge_ngn=$8, unit=$9, duties_note=$10, active=$11 where id=$1`,
        [data.id, data.mode, data.destination, data.service, data.minKg, data.maxKg, data.priceNgn, data.minChargeNgn, data.unit, data.dutiesNote, data.active],
      );
    } else {
      await sql.query(
        `insert into rate_bands (mode, destination, service, min_kg, max_kg, price_ngn, min_charge_ngn, unit, duties_note, active)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [data.mode, data.destination, data.service, data.minKg, data.maxKg, data.priceNgn, data.minChargeNgn, data.unit, data.dutiesNote, data.active],
      );
    }
    await audit(sql, me.userId, "save_rate", "rate", data.destination, `${data.mode} ${data.priceNgn}`);
    return { ok: true };
  });

export const adminSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (!me.caps.staff && !me.caps.rates) throw new Error("Your role cannot perform that action.");
    const rows = await sql.query<{ key: string; value: string }>(`select key, value from settings order by key`);
    const notices = await sql.query<{ id: number; title: string; body: string; active: boolean }>(
      `select id, title, body, active from notices order by id desc`,
    );
    const countries = await sql.query<{
      code: string;
      name: string;
      worldwide: boolean;
      air_from_ng: boolean;
      docs_note: string;
    }>(`select code, name, worldwide, air_from_ng, docs_note from service_countries order by name`);
    return {
      settings: Object.fromEntries(rows.map((row) => [row.key, row.value])),
      notices,
      countries: countries.map((country) => ({
        code: country.code,
        name: country.name,
        worldwide: country.worldwide,
        airFromNg: country.air_from_ng,
        docsNote: country.docs_note,
      })),
    };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { settings?: Record<string, string> };
    const settings = raw.settings ?? {};
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(settings)) {
      if (!/^[a-z_]+$/.test(key)) continue;
      clean[key] = String(value ?? "").slice(0, 300);
    }
    return { settings: clean };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "staff");
    for (const [key, value] of Object.entries(data.settings)) {
      await sql.query(
        `insert into settings (key, value) values ($1,$2) on conflict (key) do update set value = excluded.value`,
        [key, value],
      );
    }
    await audit(sql, me.userId, "settings", "settings", "workspace", Object.keys(data.settings).join(","));
    return { ok: true };
  });

export const saveNotice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      id: raw.id == null || raw.id === "" ? null : Number(raw.id),
      title: text(raw.title, 120),
      body: text(raw.body, 500),
      active: raw.active !== false,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "rates");
    if (data.title.length < 3) throw new Error("Notice title is required.");
    if (data.id) {
      await sql.query(`update notices set title=$2, body=$3, active=$4 where id=$1`, [
        data.id,
        data.title,
        data.body,
        data.active,
      ]);
    } else {
      await sql.query(`insert into notices (title, body, active) values ($1,$2,$3)`, [
        data.title,
        data.body,
        data.active,
      ]);
    }
    await audit(sql, me.userId, "notice", "notice", data.title, data.active ? "on" : "off");
    return { ok: true };
  });

export const listStaff = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "staff");
    const people = await sql.query<{
      user_id: string;
      full_name: string;
      email: string;
      role: string;
      location: string;
      status: string;
    }>(`select user_id, full_name, email, role, location, status from profiles order by role, full_name`);
    const invites = await sql.query<{ id: number; email: string; full_name: string; role: string; location: string }>(
      `select id, email, full_name, role, location from staff_invites where consumed_at is null order by id desc`,
    );
    return { people, invites };
  });

export const saveStaff = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      email: text(raw.email, 160).toLowerCase(),
      fullName: text(raw.fullName, 120),
      role: text(raw.role, 40),
      location: text(raw.location, 20) || "nigeria",
      userId: text(raw.userId, 80),
      status: text(raw.status, 20),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "staff");
    if (!ROLE_SET.has(data.role) || data.role === "customer") {
      throw new Error("Choose a staff role.");
    }
    const location = ["nigeria", "usa", "all"].includes(data.location) ? data.location : "nigeria";
    if (data.userId) {
      const target = await sql.query<{ role: string }>(`select role from profiles where user_id = $1`, [data.userId]);
      if (!target[0]) throw new Error("Staff profile not found.");
      const status = data.status === "suspended" || data.status === "deactivated" ? data.status : "active";
      if (target[0].role === "super_admin" && (data.role !== "super_admin" || status !== "active")) {
        const others = await sql.query<{ n: number }>(
          `select count(*)::int as n from profiles where role = 'super_admin' and status = 'active' and user_id <> $1`,
          [data.userId],
        );
        if ((others[0]?.n ?? 0) < 1) throw new Error("Keep at least one active super admin.");
      }
      if (data.userId === me.userId && status !== "active") throw new Error("You cannot deactivate your own account.");
      await sql.query(`update profiles set role=$2, location=$3, status=$4, full_name=coalesce(nullif($5,''), full_name) where user_id=$1`, [
        data.userId,
        data.role,
        location,
        status,
        data.fullName,
      ]);
      await audit(sql, me.userId, "staff_update", "profile", data.userId, `${data.role} ${status}`);
      return { ok: true };
    }
    if (!data.email.includes("@") || data.fullName.length < 2) throw new Error("Name and email are required.");
    const existing = await sql.query<{ user_id: string }>(`select user_id from profiles where email = $1`, [data.email]);
    if (existing[0]) {
      const current = await sql.query<{ role: string }>(`select role from profiles where user_id = $1`, [existing[0].user_id]);
      if (current[0]?.role === "super_admin" && data.role !== "super_admin") {
        const others = await sql.query<{ n: number }>(
          `select count(*)::int as n from profiles where role = 'super_admin' and status = 'active' and user_id <> $1`,
          [existing[0].user_id],
        );
        if ((others[0]?.n ?? 0) < 1) throw new Error("Keep at least one active super admin.");
      }
      await sql.query(`update profiles set role=$2, location=$3, full_name=$4, status='active' where user_id=$1`, [
        existing[0].user_id,
        data.role,
        location,
        data.fullName,
      ]);
    } else {
      await sql.query(
        `insert into staff_invites (email, full_name, role, location, created_by) values ($1,$2,$3,$4,$5)
         on conflict (email) do update set full_name=excluded.full_name, role=excluded.role, location=excluded.location, consumed_at=null`,
        [data.email, data.fullName, data.role, location, me.userId],
      );
    }
    await audit(sql, me.userId, "staff_invite", "profile", data.email, data.role);
    return { ok: true };
  });

export const searchAudit = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ query: text((input as { query?: string })?.query, 80) }))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "audit");
    const q = `%${data.query.replace(/[%_]/g, "")}%`;
    const rows = await sql.query<{
      id: number;
      actor_id: string;
      action: string;
      entity: string;
      entity_id: string | null;
      reason: string;
      detail: string;
      created_at: unknown;
      full_name: string | null;
    }>(
      `select a.id, a.actor_id, a.action, a.entity, a.entity_id, a.reason, a.detail, a.created_at, p.full_name
       from audit_logs a left join profiles p on p.user_id = a.actor_id
       where $1 = '%%' or a.action ilike $1 or a.detail ilike $1 or a.entity ilike $1 or a.reason ilike $1 or p.full_name ilike $1
       order by a.id desc limit 80`,
      [data.query ? q : "%%"],
    );
    return rows.map((row) => ({
      id: row.id,
      actor: row.full_name || row.actor_id,
      action: row.action,
      entity: row.entity,
      entityId: row.entity_id,
      reason: row.reason,
      detail: row.detail,
      createdAt: iso(row.created_at),
    }));
  });

export const seaDesk = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "sea");
    const vessels = await sql.query<{ id: number; code: string; vessel: string; cutoff: string; etd: string; eta: string; status: string }>(
      `select id, code, vessel, cutoff, etd, eta, status from vessel_schedules order by id`,
    );
    const batches = await sql.query<{ id: number; code: string; vessel_code: string | null; status: string; notes: string }>(
      `select id, code, vessel_code, status, notes from cargo_batches order by id desc`,
    );
    const links = await sql.query<{ batch_id: number; booking_id: number; reference: string | null }>(
      `select bb.batch_id, bb.booking_id, b.reference from batch_bookings bb join bookings b on b.id = bb.booking_id`,
    );
    const loose = await sql.query<{ id: number; reference: string | null; verified_weight_kg: number | null; recipient_city: string }>(
      `select id, reference, verified_weight_kg, recipient_city from bookings
       where mode = 'sea' and status not in ('draft','rejected')
         and id not in (select booking_id from batch_bookings)
       order by id`,
    );
    return {
      vessels,
      loose: loose.map((row) => ({
        id: row.id,
        reference: row.reference,
        weightKg: num(row.verified_weight_kg),
        city: row.recipient_city,
      })),
      batches: batches.map((batch) => ({
        id: batch.id,
        code: batch.code,
        vesselCode: batch.vessel_code,
        status: batch.status,
        notes: batch.notes,
        bookings: links
          .filter((link) => link.batch_id === batch.id)
          .map((link) => ({ id: link.booking_id, reference: link.reference })),
      })),
    };
  });

export const saveBatch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    const ids = Array.isArray(raw.bookingIds) ? raw.bookingIds.map((id) => Number(id)).filter((id) => Number.isInteger(id)) : [];
    return {
      code: text(raw.code, 40),
      vesselCode: text(raw.vesselCode, 40),
      notes: text(raw.notes, 240),
      bookingIds: ids.slice(0, 100),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "sea");
    if (data.code.length < 3) throw new Error("Batch code is required.");
    const inserted = await sql.query<{ id: number }>(
      `insert into cargo_batches (code, vessel_code, notes) values ($1,$2,$3) returning id`,
      [data.code, data.vesselCode || null, data.notes],
    );
    for (const bookingId of data.bookingIds) {
      await sql.query(
        `insert into batch_bookings (batch_id, booking_id) values ($1,$2) on conflict (booking_id) do nothing`,
        [inserted[0].id, bookingId],
      );
    }
    await audit(sql, me.userId, "sea_batch", "batch", data.code, `${data.bookingIds.length} bookings`);
    return { id: inserted[0].id };
  });

export const setQuote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return { id: Number(raw.id), amount: num(raw.amount) ?? 0, note: text(raw.note, 240) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "quote");
    if (data.amount <= 0) throw new Error("Enter a quote above zero.");
    const row = await bookingById(sql, data.id);
    if (row.payment_status === "verified") throw new Error("Payment is already confirmed.");
    await sql.query(
      `update bookings set charge_ngn=$2, quote_ngn=$2, duties_note=$3, status=case when status='quote_requested' then 'booked' else status end, updated_at=now() where id=$1`,
      [row.id, data.amount, data.note || row.duties_note || "Duties and taxes are excluded."],
    );
    const fresh = await bookingById(sql, row.id);
    await upsertInvoice(sql, fresh, data.amount, fresh.duties_note || "Duties and taxes are excluded.");
    await notify(sql, row.user_id, row.id, `${row.reference}: MEG quoted ${data.amount} NGN.`);
    await audit(sql, me.userId, "set_quote", "booking", String(row.id), String(data.amount), data.note);
    return { ok: true };
  });

export const attachCarrier = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return { id: Number(raw.id), carrierName: text(raw.carrierName, 60), carrierTracking: text(raw.carrierTracking, 40) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "status", "any");
    if (!me.caps.quote && me.role !== "usa_ops" && me.role !== "super_admin" && me.role !== "ops_manager") {
      throw new Error("Your role cannot attach a carrier number.");
    }
    if (data.carrierTracking.length < 4) throw new Error("Enter the carrier tracking number.");
    const row = await bookingById(sql, data.id);
    await sql.query(`update bookings set carrier_name=$2, carrier_tracking=$3, updated_at=now() where id=$1`, [
      row.id,
      data.carrierName || "DHL",
      data.carrierTracking,
    ]);
    await addEvent(
      sql,
      row.id,
      "carrier",
      "Carrier tracking attached",
      "Handover",
      `${data.carrierName || "Carrier"} ${data.carrierTracking}`,
      me.userId,
    );
    await notify(sql, row.user_id, row.id, `${row.reference}: carrier tracking ${data.carrierTracking}.`);
    await audit(sql, me.userId, "carrier", "booking", String(row.id), data.carrierTracking);
    return { ok: true };
  });

export const farmQueue = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FarmRequest[]> => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "farms");
    const rows = await sql.query<{
      id: number;
      product_name: string;
      category: string;
      quantity: string;
      grade: string;
      packaging: string;
      delivery_country: string;
      status: string;
      quote_ngn: number | null;
      quote_note: string;
      supplier_name: string;
      eligibility_note: string;
      created_at: unknown;
      full_name: string;
    }>(
      `select f.*, p.full_name from farm_requests f join profiles p on p.user_id = f.user_id order by f.id desc limit 100`,
    );
    return rows.map((row) => ({
      id: row.id,
      productName: row.product_name,
      category: row.category,
      quantity: row.quantity,
      grade: row.grade,
      packaging: row.packaging,
      deliveryCountry: row.delivery_country,
      status: row.status,
      quoteNgn: num(row.quote_ngn),
      quoteNote: row.quote_note,
      supplierName: row.supplier_name,
      eligibilityNote: row.eligibility_note,
      createdAt: iso(row.created_at),
      customerName: row.full_name,
    }));
  });

export const updateFarm = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as Record<string, unknown>;
    return {
      id: Number(raw.id),
      status: text(raw.status, 40),
      quoteNgn: num(raw.quoteNgn),
      quoteNote: text(raw.quoteNote, 300),
      supplierName: text(raw.supplierName, 120),
      eligibilityNote: text(raw.eligibilityNote, 300),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireCap(sql, context.userId, "farms");
    const allowed = ["requested", "quoted", "sourcing", "quality_check", "packed", "eligibility_check", "blocked", "closed"];
    if (!allowed.includes(data.status)) throw new Error("Unknown farm status.");
    await sql.query(
      `update farm_requests set status=$2, quote_ngn=$3, quote_note=$4, supplier_name=$5, eligibility_note=$6, updated_at=now() where id=$1`,
      [data.id, data.status, data.quoteNgn, data.quoteNote, data.supplierName, data.eligibilityNote],
    );
    await audit(sql, me.userId, "farm", "farm_request", String(data.id), data.status);
    return { ok: true };
  });

export const cargoLabel = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => ({ boxId: text((input as { boxId?: string })?.boxId, 40) }))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireCap(sql, context.userId, "ops");
    const rows = await sql.query<{
      box_id: string;
      weight_kg: number;
      reference: string | null;
      recipient_name: string;
      recipient_city: string;
      recipient_state: string;
      recipient_country: string;
      mode: string;
    }>(
      `select z.box_id, z.weight_kg, b.reference, b.recipient_name, b.recipient_city, b.recipient_state, b.recipient_country, b.mode
       from pieces z join bookings b on b.id = z.booking_id where z.box_id = $1`,
      [data.boxId],
    );
    if (!rows[0]) throw new Error("Box not found.");
    const mod = (await import("qrcode")) as {
      toDataURL?: (text: string, opts?: { margin?: number; width?: number }) => Promise<string>;
      default?: { toDataURL: (text: string, opts?: { margin?: number; width?: number }) => Promise<string> };
    };
    const toDataURL = mod.toDataURL ?? mod.default?.toDataURL;
    if (!toDataURL) throw new Error("Could not build the label code.");
    const dataUrl = await toDataURL(rows[0].box_id, { margin: 1, width: 280 });
    return {
      boxId: rows[0].box_id,
      weightKg: Number(rows[0].weight_kg),
      reference: rows[0].reference,
      recipientName: rows[0].recipient_name,
      city: rows[0].recipient_city,
      state: rows[0].recipient_state,
      country: rows[0].recipient_country,
      mode: rows[0].mode,
      qr: dataUrl,
    };
  });
