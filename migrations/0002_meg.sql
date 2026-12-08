-- MEG freight operations. Config tables are shared operational data.
-- Customer and staff rows are always scoped by the verified user id in server functions.

create table if not exists meg_counters (
  name text primary key,
  value integer not null default 0
);

create table if not exists profiles (
  user_id text primary key,
  full_name text not null,
  email text not null,
  phone text,
  role text not null default 'customer',
  location text not null default 'nigeria',
  contact_confirmed boolean not null default false,
  notify_email boolean not null default true,
  notify_sms boolean not null default true,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists staff_invites (
  id serial primary key,
  email text not null unique,
  full_name text not null,
  role text not null,
  location text not null default 'nigeria',
  created_by text not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists addresses (
  id serial primary key,
  user_id text not null,
  label text not null,
  kind text not null,
  name text not null,
  phone text not null,
  line1 text not null,
  city text not null,
  state text not null,
  postal text not null default '',
  country text not null,
  created_at timestamptz not null default now()
);
create index if not exists addresses_user_idx on addresses (user_id);

create table if not exists restriction_rules (
  id serial primary key,
  keyword text not null,
  classification text not null,
  reason text not null,
  next_action text not null,
  active boolean not null default true
);

create table if not exists rate_bands (
  id serial primary key,
  mode text not null,
  destination text not null,
  service text not null,
  min_kg double precision not null,
  max_kg double precision,
  price_ngn double precision not null,
  min_charge_ngn double precision not null,
  unit text not null default 'kg',
  duties_note text not null,
  active boolean not null default true
);

create table if not exists dropoff_sites (
  id serial primary key,
  name text not null,
  address text not null,
  hours text not null,
  cutoff_note text not null,
  active boolean not null default true
);

create table if not exists notices (
  id serial primary key,
  title text not null,
  body text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists service_countries (
  code text primary key,
  name text not null,
  region text not null,
  air_from_ng boolean not null default false,
  worldwide boolean not null default false,
  docs_note text not null
);

create table if not exists vessel_schedules (
  id serial primary key,
  code text not null unique,
  vessel text not null,
  cutoff text not null,
  etd text not null,
  eta text not null,
  status text not null default 'published'
);

create table if not exists settings (
  key text primary key,
  value text not null
);

create table if not exists bookings (
  id serial primary key,
  user_id text not null,
  reference text unique,
  mode text not null,
  status text not null,
  purpose text not null default '',
  destination_country text not null,
  service text not null default 'door_to_door',
  door_to_door boolean not null default true,
  sender_name text not null default '',
  sender_phone text not null default '',
  sender_line1 text not null default '',
  sender_city text not null default '',
  sender_state text not null default '',
  sender_country text not null default 'Nigeria',
  recipient_name text not null default '',
  recipient_phone text not null default '',
  recipient_line1 text not null default '',
  recipient_city text not null default '',
  recipient_state text not null default '',
  recipient_postal text not null default '',
  recipient_country text not null default '',
  estimated_pieces integer,
  estimated_weight_kg double precision,
  estimated_cbm double precision,
  verified_weight_kg double precision,
  chargeable_kg double precision,
  quote_ngn double precision,
  charge_ngn double precision,
  rate_snapshot text,
  payment_status text not null default 'unpaid',
  compliance_status text not null default 'pending',
  dropoff_deadline text,
  carrier_name text,
  carrier_tracking text,
  undeclared_note text,
  duties_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookings_user_idx on bookings (user_id);
create index if not exists bookings_status_idx on bookings (status);

create table if not exists shipment_items (
  id serial primary key,
  booking_id integer not null references bookings (id) on delete cascade,
  description text not null,
  quantity integer not null,
  declared_value_ngn double precision not null,
  purpose text not null default '',
  classification text not null,
  classification_reason text not null,
  next_action text not null,
  matched_keyword text,
  inspection_status text not null default 'declared',
  inspection_notes text not null default ''
);
create index if not exists items_booking_idx on shipment_items (booking_id);

create table if not exists pieces (
  id serial primary key,
  booking_id integer not null references bookings (id) on delete cascade,
  piece_index integer not null,
  weight_kg double precision not null,
  length_cm double precision not null,
  width_cm double precision not null,
  height_cm double precision not null,
  box_id text unique,
  unique (booking_id, piece_index)
);
create index if not exists pieces_booking_idx on pieces (booking_id);

create table if not exists invoices (
  id serial primary key,
  booking_id integer not null unique references bookings (id) on delete cascade,
  user_id text not null,
  number text not null unique,
  amount_ngn double precision not null,
  status text not null,
  duties_note text not null,
  issued_at timestamptz not null default now()
);

create table if not exists payments (
  id serial primary key,
  invoice_id integer not null references invoices (id) on delete cascade,
  booking_id integer not null,
  user_id text not null,
  amount_ngn double precision not null,
  method text not null,
  reference text not null,
  status text not null,
  verified_by text,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists payments_booking_idx on payments (booking_id);

create table if not exists shipment_events (
  id serial primary key,
  booking_id integer not null references bookings (id) on delete cascade,
  status text not null,
  label text not null,
  location text not null,
  note text not null default '',
  public_visible boolean not null default true,
  actor_id text,
  created_at timestamptz not null default now()
);
create index if not exists events_booking_idx on shipment_events (booking_id);

create table if not exists notifications (
  id serial primary key,
  user_id text,
  booking_id integer,
  recipient_phone text,
  channel text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id);

create table if not exists support_cases (
  id serial primary key,
  booking_id integer not null,
  kind text not null,
  note text not null,
  status text not null default 'open',
  actor_id text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists delivery_records (
  booking_id integer primary key references bookings (id) on delete cascade,
  receiver_name text not null,
  note text not null default '',
  actor_id text not null,
  delivered_at timestamptz not null default now()
);

create table if not exists compliance_decisions (
  id serial primary key,
  booking_id integer not null,
  decision text not null,
  notes text not null,
  actor_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id serial primary key,
  actor_id text not null,
  action text not null,
  entity text not null,
  entity_id text,
  reason text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_logs (created_at desc);

create table if not exists cargo_batches (
  id serial primary key,
  code text not null unique,
  vessel_code text,
  status text not null default 'open',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists batch_bookings (
  batch_id integer not null references cargo_batches (id) on delete cascade,
  booking_id integer not null unique references bookings (id) on delete cascade,
  primary key (batch_id, booking_id)
);

create table if not exists farm_products (
  id serial primary key,
  name text not null,
  category text not null,
  unit text not null,
  note text not null default '',
  available boolean not null default true
);

create table if not exists farm_requests (
  id serial primary key,
  user_id text not null,
  product_name text not null,
  category text not null default '',
  quantity text not null,
  grade text not null default '',
  packaging text not null default '',
  delivery_country text not null,
  status text not null default 'requested',
  quote_ngn double precision,
  quote_note text not null default '',
  supplier_name text not null default '',
  eligibility_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists farm_user_idx on farm_requests (user_id);

-- Operational configuration. Not personal data.
insert into dropoff_sites (name, address, hours, cutoff_note)
select 'MEG Lagos Intake', '14 Adebanjo Close, Isolo, Lagos', 'Monday–Friday 08:00–16:30, Saturday 09:00–14:00',
  'Air cargo should arrive by 15:00, two working days before the planned uplift. This is an operational window, not a carrier guarantee.'
where not exists (select 1 from dropoff_sites);

insert into notices (title, body)
select 'Air intake is open in Lagos',
  'December air freight is accepting declared household cargo for the United States. Sea freight bookings are open for the January 2027 vessels. The item checker is a screening aid, not a customs ruling.'
where not exists (select 1 from notices);

insert into settings (key, value) values
  ('air_open', 'true'),
  ('sea_open', 'true'),
  ('worldwide_open', 'true'),
  ('bank_name', 'MEG Logistics'),
  ('bank_bank', 'Settlement bank — Nigeria'),
  ('bank_number', '0123456789'),
  ('bank_note', 'Use the booking reference as the transfer narration. Finance releases a box number only after the credit is confirmed.')
on conflict (key) do nothing;

insert into service_countries (code, name, region, air_from_ng, worldwide, docs_note) values
  ('US', 'United States', 'North America', true, true, 'US-bound food and agricultural goods may need prior notice, importer details, or FDA-related documents. Duties and taxes are excluded from the MEG fare.'),
  ('GB', 'United Kingdom', 'Europe', false, true, 'Commercial invoices and a clear contents list are expected. Duties are excluded. MEG attaches a carrier tracking number after the shipment is handed over.'),
  ('CA', 'Canada', 'North America', false, true, 'Declare food, cosmetics, and wooden items explicitly. Duties are excluded.'),
  ('DE', 'Germany', 'Europe', false, true, 'Include a contents list with values. Duties and VAT are excluded from the MEG quote.'),
  ('AE', 'United Arab Emirates', 'Middle East', false, true, 'Some cosmetics, drones, and communication devices need extra documents. Confirm before drop-off.'),
  ('GH', 'Ghana', 'West Africa', false, true, 'Regional parcels still need a full declaration. Duties are excluded.'),
  ('ZA', 'South Africa', 'Africa', false, true, 'Provide values in naira and a plain-language description of each item.')
on conflict (code) do nothing;

insert into vessel_schedules (code, vessel, cutoff, etd, eta) values
  ('MEG-SEA-JAN-01', 'MV Atlantic Palm', '8 Jan 2027', '12 Jan 2027', '2 Feb 2027'),
  ('MEG-SEA-JAN-02', 'MV Lagos Star', '22 Jan 2027', '26 Jan 2027', '16 Feb 2027')
on conflict (code) do nothing;

insert into rate_bands (mode, destination, service, min_kg, max_kg, price_ngn, min_charge_ngn, unit, duties_note) values
  ('air', 'United States', 'door_to_door', 0, 5, 9800, 32000, 'kg', 'The fare covers MEG air freight and contracted US doorstep delivery. Customs duties, taxes, and exceptional exams are excluded.'),
  ('air', 'United States', 'door_to_door', 5, 20, 8600, 32000, 'kg', 'The fare covers MEG air freight and contracted US doorstep delivery. Customs duties, taxes, and exceptional exams are excluded.'),
  ('air', 'United States', 'door_to_door', 20, 50, 7600, 32000, 'kg', 'The fare covers MEG air freight and contracted US doorstep delivery. Customs duties, taxes, and exceptional exams are excluded.'),
  ('air', 'United States', 'door_to_door', 50, null, 6900, 32000, 'kg', 'The fare covers MEG air freight and contracted US doorstep delivery. Customs duties, taxes, and exceptional exams are excluded.'),
  ('air', 'United States', 'warehouse', 0, null, 6200, 24000, 'kg', 'Warehouse service ends at the MEG US partner. It does not include doorstep delivery. Duties are excluded.'),
  ('sea', 'United States', 'door_to_door', 0, null, 185000, 185000, 'revenue_ton', 'Sea fare is per revenue ton, the higher of metric tons or cubic metres, minimum one ton. Duties are excluded.'),
  ('worldwide', 'United Kingdom', 'door_to_door', 0, null, 14500, 45000, 'kg', 'This is an MEG estimate. The carrier invoice can replace it. Duties are excluded.'),
  ('worldwide', 'Canada', 'door_to_door', 0, null, 12500, 42000, 'kg', 'This is an MEG estimate until a carrier quote is attached. Duties are excluded.'),
  ('worldwide', 'Germany', 'door_to_door', 0, null, 14800, 45000, 'kg', 'This is an MEG estimate until a carrier quote is attached. Duties are excluded.'),
  ('worldwide', 'Ghana', 'door_to_door', 0, null, 6500, 18000, 'kg', 'Regional estimate. Duties are excluded.'),
  ('worldwide', 'United Arab Emirates', 'door_to_door', 0, null, 13200, 40000, 'kg', 'Estimate only. Restricted devices may be removed. Duties are excluded.'),
  ('worldwide', 'South Africa', 'door_to_door', 0, null, 11000, 36000, 'kg', 'Estimate only. Duties are excluded.');

insert into restriction_rules (keyword, classification, reason, next_action) values
  ('firearm', 'prohibited', 'Firearms are not accepted on MEG air or sea cargo.', 'Remove the item. It cannot travel on this booking.'),
  ('ammunition', 'prohibited', 'Ammunition is prohibited.', 'Remove the item before drop-off.'),
  ('explosive', 'prohibited', 'Explosives and fireworks are prohibited.', 'Do not bring this item to intake.'),
  ('firework', 'prohibited', 'Fireworks are prohibited.', 'Do not bring this item to intake.'),
  ('cocaine', 'prohibited', 'Illegal drugs are prohibited.', 'Do not declare or tender illegal drugs.'),
  ('heroin', 'prohibited', 'Illegal drugs are prohibited.', 'Do not declare or tender illegal drugs.'),
  ('narcotic', 'prohibited', 'Narcotics are prohibited.', 'Remove the item.'),
  ('ivory', 'prohibited', 'Ivory and endangered-wildlife products are prohibited.', 'Remove the item.'),
  ('counterfeit', 'prohibited', 'Counterfeit goods are prohibited.', 'Remove the item.'),
  ('pepper spray', 'prohibited', 'Self-defence sprays are prohibited on aircraft.', 'Remove the item.'),
  ('tear gas', 'prohibited', 'Tear gas is prohibited.', 'Remove the item.'),
  ('cash', 'prohibited', 'Loose currency is not carried as cargo.', 'Move funds through a bank, not a carton.'),
  ('lithium', 'restricted', 'Lithium batteries are restricted and must be declared, protected against short circuit, and sometimes removed.', 'Keep the item in the declaration so compliance can accept or refuse it.'),
  ('power bank', 'restricted', 'Power banks are spare lithium batteries and are restricted on air cargo.', 'Declare the quantity. Intake may ask you to remove them.'),
  ('battery', 'restricted', 'Batteries are restricted. Installed batteries differ from spare batteries.', 'State whether the battery is inside a device or packed loose.'),
  ('laptop', 'restricted', 'Laptops contain lithium batteries and need a clear declaration.', 'List brand and quantity. Do not hide them inside clothing.'),
  ('phone', 'restricted', 'Phones contain lithium batteries.', 'List the quantity. Spare phones may be limited.'),
  ('tablet', 'restricted', 'Tablets contain lithium batteries.', 'List the quantity.'),
  ('drone', 'restricted', 'Drones are restricted and may need extra documents at destination.', 'Expect a compliance review before acceptance.'),
  ('medicine', 'restricted', 'Medicines are restricted and may need a prescription or be refused.', 'Keep them in original packs and expect a review.'),
  ('pharmaceutical', 'restricted', 'Pharmaceuticals need a compliance review.', 'Do not mix them with general cargo without a decision.'),
  ('supplement', 'restricted', 'Supplements can be treated as food or drugs at the US border.', 'Declare them. They may be held or removed.'),
  ('yam', 'restricted', 'Fresh and some dried agricultural produce for the US may need permits or prior notice.', 'A compliance officer must clear this before a box number is issued.'),
  ('garri', 'restricted', 'Processed cassava products can be restricted as agricultural goods.', 'Declare the form (dry, sealed) and wait for review.'),
  ('palm oil', 'restricted', 'Edible oils are restricted on this lane and can leak or be refused.', 'Pack only if compliance accepts the item. Duties are not included.'),
  ('stockfish', 'restricted', 'Dried fish is a restricted agricultural product for US entry.', 'Expect a manual review. It may be rejected at intake.'),
  ('dried fish', 'restricted', 'Dried fish is restricted agricultural cargo.', 'Keep it in the declaration for review.'),
  ('seed', 'restricted', 'Seeds often need a permit and are frequently refused.', 'Do not assume they can travel.'),
  ('plantain', 'restricted', 'Fresh produce is restricted.', 'Compliance must decide before acceptance.'),
  ('meat', 'restricted', 'Meat products are restricted and often prohibited by destination rules.', 'Expect refusal unless compliance confirms otherwise.'),
  ('honey', 'restricted', 'Honey is a restricted agricultural product.', 'Declare it for review.'),
  ('perfume', 'restricted', 'Perfumes are flammable liquids and are restricted on air cargo.', 'Limit quantity and expect a review.'),
  ('alcohol', 'restricted', 'Alcohol is restricted and may be refused on air.', 'Declare the volume.'),
  ('cosmetic', 'restricted', 'Creams and cosmetics can be liquids or regulated goods.', 'List them separately from clothing.'),
  ('liquid', 'restricted', 'Liquids are restricted on air freight.', 'State the container size. Intake may reject leaking packs.'),
  ('powder', 'restricted', 'Unidentified powders are restricted until compliance identifies them.', 'Name the powder. Unknown powders stay in review.'),
  ('aerosol', 'restricted', 'Aerosols are restricted dangerous goods.', 'Expect refusal on air if they are pressurised.'),
  ('clothing', 'allowed', 'Ordinary clothing is accepted when it is dry, clean, and fully declared.', 'You can include this item in an air booking.'),
  ('shirt', 'allowed', 'Ordinary shirts are accepted.', 'Include quantity and a simple description.'),
  ('dress', 'allowed', 'Ordinary dresses are accepted.', 'Include quantity.'),
  ('ankara', 'allowed', 'Ankara and similar fabrics or garments are accepted when declared.', 'State whether it is fabric or finished clothing.'),
  ('fabric', 'allowed', 'Dry fabric is accepted.', 'No food or powder folded inside the bolt.'),
  ('lace', 'allowed', 'Lace fabric and clothing are accepted.', 'Declare the quantity.'),
  ('shoes', 'allowed', 'Ordinary shoes are accepted.', 'Pairs should be clean and free of soil.'),
  ('sneaker', 'allowed', 'Ordinary sneakers are accepted.', 'Remove loose batteries or lights if they are separate.'),
  ('book', 'allowed', 'Books and documents are accepted.', 'List them as documents or books, not as "miscellaneous".'),
  ('document', 'allowed', 'Paper documents are accepted.', 'Do not enclose cash or cards you cannot afford to lose.'),
  ('wig', 'allowed', 'Wigs and hairpieces are accepted.', 'Declare the quantity.'),
  ('handbag', 'allowed', 'Handbags are accepted when empty of restricted goods.', 'Open pockets are checked at intake.'),
  ('towel', 'allowed', 'Household linens are accepted.', 'They must be dry.'),
  ('toy', 'allowed', 'Toys without loose batteries are generally accepted.', 'If the toy has a battery, describe it. Batteries are restricted.');

insert into farm_products (name, category, unit, note) values
  ('Ijebu garri', 'Cassava', '25kg bag', 'Export eligibility is checked before any shipment is booked.'),
  ('Ofada rice', 'Grains', '50kg bag', 'Grade and moisture must be stated on the request.'),
  ('Dried crayfish', 'Seafood', 'kg', 'Agricultural and food rules apply on US-bound lanes.'),
  ('Ginger', 'Spices', 'kg', 'State dried or fresh. Fresh produce is often restricted.'),
  ('Cashew nuts', 'Nuts', 'kg', 'Request a grade: whole, split, or raw in shell.'),
  ('Hibiscus (zobo)', 'Herbs', 'kg', 'Dried flowers only in the standard offer.'),
  ('Shea butter', 'Oils and butters', 'kg', 'Cosmetic-grade shea still needs an eligibility check.'),
  ('Palm oil', 'Oils', 'litre', 'Restricted on air. Procurement will say if a lane can take it.');
