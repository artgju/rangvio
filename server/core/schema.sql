CREATE TABLE IF NOT EXISTS platform (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  active boolean NOT NULL DEFAULT true
);
INSERT INTO platform (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS shops (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('standard', 'premium')),
  active boolean NOT NULL DEFAULT true,
  self_manage boolean NOT NULL DEFAULT false,
  program jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'owner', 'barber')),
  active boolean NOT NULL DEFAULT true,
  shop_id text REFERENCES shops(id),
  CHECK ((role = 'admin') = (shop_id IS NULL))
);
ALTER TABLE staff ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  staff_id text NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS customers (
  id text PRIMARY KEY,
  shop_id text NOT NULL REFERENCES shops(id),
  name text NOT NULL,
  street text NOT NULL,
  name_key text NOT NULL,
  street_key text NOT NULL,
  rank_id text NOT NULL,
  points integer NOT NULL CHECK (points >= 0),
  entered_rank_at timestamptz NOT NULL,
  expiry_at timestamptz,
  anonymized_at timestamptz,
  UNIQUE (shop_id, name_key, street_key),
  UNIQUE (shop_id, id)
);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
CREATE INDEX IF NOT EXISTS customers_due ON customers (expiry_at) WHERE expiry_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS cards (
  token text PRIMARY KEY,
  qr_code text NOT NULL UNIQUE,
  serial text NOT NULL UNIQUE,
  customer_id text NOT NULL REFERENCES customers(id),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_card ON cards (customer_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS wallet_sync (
  card_token text NOT NULL REFERENCES cards(token) ON DELETE CASCADE,
  vendor text NOT NULL CHECK (vendor IN ('apple', 'google')),
  synced_revision integer NOT NULL DEFAULT 0 CHECK (synced_revision >= 0),
  failed_revision integer,
  retry_after timestamptz,
  PRIMARY KEY (card_token, vendor)
);
ALTER TABLE wallet_sync ADD COLUMN IF NOT EXISTS failed_revision integer;
ALTER TABLE wallet_sync ADD COLUMN IF NOT EXISTS retry_after timestamptz;

CREATE TABLE IF NOT EXISTS wallet_devices (
  card_token text NOT NULL REFERENCES cards(token) ON DELETE CASCADE,
  device_id text NOT NULL,
  push_token text NOT NULL,
  PRIMARY KEY (card_token, device_id)
);
CREATE INDEX IF NOT EXISTS wallet_device_lookup ON wallet_devices (device_id);

CREATE TABLE IF NOT EXISTS bookings (
  shop_id text NOT NULL REFERENCES shops(id),
  request_id text NOT NULL,
  customer_id text NOT NULL,
  staff_id text NOT NULL REFERENCES staff(id),
  qr_code text NOT NULL,
  services jsonb NOT NULL,
  points integer NOT NULL CHECK (points >= 0),
  previous_rank text NOT NULL,
  rank text NOT NULL,
  booked_at timestamptz NOT NULL,
  PRIMARY KEY (shop_id, request_id),
  FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id text PRIMARY KEY,
  shop_id text REFERENCES shops(id),
  staff_id text REFERENCES staff(id),
  event text NOT NULL,
  customer_id text,
  recorded_at timestamptz NOT NULL,
  FOREIGN KEY (shop_id, customer_id) REFERENCES customers (shop_id, id)
);
ALTER TABLE audit_events ALTER COLUMN staff_id DROP NOT NULL;

ALTER TABLE shops ADD COLUMN IF NOT EXISTS brand jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS nearby jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS nearby_window text NOT NULL DEFAULT '';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS created_at timestamptz;
