export type Mode = "air" | "sea" | "worldwide";
export type ServiceLevel = "door_to_door" | "warehouse";
export type Classification = "allowed" | "restricted" | "prohibited" | "unknown";

export type Caps = {
  ops: boolean;
  intake: boolean;
  compliance: boolean;
  finance: boolean;
  support: boolean;
  rates: boolean;
  rules: boolean;
  staff: boolean;
  sea: boolean;
  farms: boolean;
  audit: boolean;
  quote: boolean;
  status: boolean;
};

export type Me = {
  userId: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  role: string;
  location: string;
  contactConfirmed: boolean;
  notifyEmail: boolean;
  notifySms: boolean;
  status: string;
  caps: Caps;
};

export type Party = {
  name: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  postal: string;
  country: string;
};

export type ItemInput = {
  description: string;
  quantity: number;
  declaredValueNgn: number;
  purpose: string;
};

export type SaveShipmentInput = {
  id?: number;
  mode: Mode;
  service: ServiceLevel;
  purpose: string;
  destinationCountry: string;
  sender: Party;
  recipient: Party;
  items: ItemInput[];
  estimatedPieces: number | null;
  estimatedWeightKg: number | null;
  estimatedCbm: number | null;
  submit: boolean;
};

export type AddressRow = Party & {
  id: number;
  label: string;
  kind: "sender" | "recipient";
};

export type ShipmentItem = {
  id: number;
  description: string;
  quantity: number;
  declaredValueNgn: number;
  purpose: string;
  classification: Classification;
  classificationReason: string;
  nextAction: string;
  matchedKeyword: string | null;
  inspectionStatus: string;
  inspectionNotes: string;
};

export type Piece = {
  id: number;
  pieceIndex: number;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  boxId: string | null;
};

export type ShipmentEvent = {
  id: number;
  status: string;
  label: string;
  location: string;
  note: string;
  createdAt: string;
};

export type Invoice = {
  id: number;
  number: string;
  amountNgn: number;
  status: string;
  dutiesNote: string;
  issuedAt: string;
};

export type PaymentRow = {
  id: number;
  amountNgn: number;
  method: string;
  reference: string;
  status: string;
  note: string;
  createdAt: string;
};

export type ShipmentSummary = {
  id: number;
  reference: string | null;
  mode: Mode;
  status: string;
  destinationCountry: string;
  recipientCity: string;
  senderCity: string;
  paymentStatus: string;
  complianceStatus: string;
  chargeNgn: number | null;
  quoteNgn: number | null;
  verifiedWeightKg: number | null;
  doorToDoor: boolean;
  service: ServiceLevel;
  updatedAt: string;
  boxIds: string[];
  customerName?: string;
};

export type SupportCase = {
  id: number;
  kind: string;
  note: string;
  status: string;
  createdAt: string;
};

export type Shipment = ShipmentSummary & {
  purpose: string;
  sender: Party;
  recipient: Party;
  estimatedPieces: number | null;
  estimatedWeightKg: number | null;
  estimatedCbm: number | null;
  chargeableKg: number | null;
  rateSnapshot: string | null;
  dropoffDeadline: string | null;
  carrierName: string | null;
  carrierTracking: string | null;
  undeclaredNote: string | null;
  dutiesNote: string | null;
  createdAt: string;
  items: ShipmentItem[];
  pieces: Piece[];
  events: ShipmentEvent[];
  invoice: Invoice | null;
  payments: PaymentRow[];
  delivery: { receiverName: string; note: string; deliveredAt: string } | null;
  cases: SupportCase[];
  bank: { name: string; bank: string; number: string; note: string } | null;
};

export type CheckResult = {
  query: string;
  classification: Classification;
  reason: string;
  nextAction: string;
  matchedKeyword: string | null;
};

export type Catalog = {
  notices: { id: number; title: string; body: string }[];
  dropoffs: { id: number; name: string; address: string; hours: string; cutoffNote: string }[];
  rates: {
    id: number;
    mode: string;
    destination: string;
    service: string;
    minKg: number;
    maxKg: number | null;
    priceNgn: number;
    minChargeNgn: number;
    unit: string;
    dutiesNote: string;
  }[];
  countries: {
    code: string;
    name: string;
    region: string;
    airFromNg: boolean;
    worldwide: boolean;
    docsNote: string;
  }[];
  vessels: { id: number; code: string; vessel: string; cutoff: string; etd: string; eta: string; status: string }[];
  farms: { id: number; name: string; category: string; unit: string; note: string }[];
  flags: { airOpen: boolean; seaOpen: boolean; worldwideOpen: boolean };
};

export type PublicTrack = {
  found: boolean;
  reference?: string;
  mode?: string;
  status?: string;
  destinationCountry?: string;
  destinationCity?: string;
  payment?: string;
  boxes?: { boxId: string; weightKg: number }[];
  events?: ShipmentEvent[];
  delivered?: boolean;
};

export type NotificationRow = {
  id: number;
  message: string;
  channel: string;
  createdAt: string;
  bookingId: number | null;
};

export type FarmRequest = {
  id: number;
  productName: string;
  category: string;
  quantity: string;
  grade: string;
  packaging: string;
  deliveryCountry: string;
  status: string;
  quoteNgn: number | null;
  quoteNote: string;
  supplierName: string;
  eligibilityNote: string;
  createdAt: string;
  customerName?: string;
};

export const TRACKING_EVENTS: { id: string; label: string; location: string }[] = [
  { id: "received_lagos", label: "Received at Lagos intake", location: "Isolo, Lagos" },
  { id: "departed_los", label: "Departed Lagos", location: "Murtala Muhammed Airport" },
  { id: "arrived_us", label: "Arrived in the United States", location: "US gateway" },
  { id: "clearance", label: "Customs clearance", location: "United States" },
  { id: "out_for_delivery", label: "Out for doorstep delivery", location: "Destination city" },
  { id: "delivered", label: "Delivered", location: "Destination" },
  { id: "held", label: "Held", location: "Facility" },
  { id: "sea_departed", label: "Vessel departed", location: "Lagos port" },
  { id: "sea_arrived", label: "Vessel arrived", location: "US port" },
];

export const STAFF_ROLES = [
  "intake",
  "ops_manager",
  "usa_ops",
  "compliance",
  "finance",
  "support",
  "procurement",
  "super_admin",
] as const;
