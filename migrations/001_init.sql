-- Copyright (C) 2026 Transport Reservation Contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later

-- 001_init.sql: Complete additive, idempotent schema for transport-reservation (PostgreSQL 18)

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('customer', 'staff', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT false,
  failed_login_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS stations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{2,10}$'),
  name text NOT NULL,
  city text NOT NULL,
  address text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origin_station_id uuid NOT NULL REFERENCES stations(id),
  destination_station_id uuid NOT NULL REFERENCES stations(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_routes_origin_ne_destination CHECK (origin_station_id <> destination_station_id),
  CONSTRAINT uq_routes_origin_destination UNIQUE (origin_station_id, destination_station_id)
);

CREATE TABLE IF NOT EXISTS vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  transport_mode text NOT NULL CHECK (transport_mode IN ('bus', 'shuttle', 'train', 'ferry')),
  layout_rows integer NOT NULL CHECK (layout_rows BETWEEN 1 AND 60),
  layout_columns integer NOT NULL CHECK (layout_columns BETWEEN 1 AND 8),
  layout_aisle_after integer NULL CHECK (layout_aisle_after IS NULL OR (layout_aisle_after >= 1 AND layout_aisle_after < layout_columns)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vehicle_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  seat_label text NOT NULL,
  row_number integer NOT NULL,
  column_number integer NOT NULL,
  seat_class text NOT NULL CHECK (seat_class IN ('economy', 'business', 'executive')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_vehicle_seats_label UNIQUE (vehicle_id, seat_label),
  CONSTRAINT uq_vehicle_seats_position UNIQUE (vehicle_id, row_number, column_number)
);

CREATE TABLE IF NOT EXISTS trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES routes(id),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  departure_at timestamptz NOT NULL,
  arrival_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  cancel_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_trips_arrival_after_departure CHECK (arrival_at > departure_at),
  CONSTRAINT uq_trips_vehicle_departure UNIQUE (vehicle_id, departure_at)
);

CREATE INDEX IF NOT EXISTS idx_trips_departure_at ON trips (departure_at);
CREATE INDEX IF NOT EXISTS idx_trips_route_departure ON trips (route_id, departure_at);

CREATE TABLE IF NOT EXISTS trip_fares (
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  seat_class text NOT NULL CHECK (seat_class IN ('economy', 'business', 'executive')),
  price_idr integer NOT NULL CHECK (price_idr >= 0),
  PRIMARY KEY (trip_id, seat_class)
);

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code text NOT NULL UNIQUE,
  trip_id uuid NOT NULL REFERENCES trips(id),
  user_id uuid NULL REFERENCES users(id),
  created_by_user_id uuid NOT NULL REFERENCES users(id),
  channel text NOT NULL CHECK (channel IN ('online', 'counter')),
  contact_name text NOT NULL,
  contact_phone text NOT NULL,
  contact_email text NULL,
  status text NOT NULL CHECK (status IN ('pending_payment', 'awaiting_verification', 'confirmed', 'cancelled', 'expired')),
  total_amount_idr integer NOT NULL CHECK (total_amount_idr >= 0),
  expires_at timestamptz NULL,
  idempotency_key text NULL,
  confirmed_at timestamptz NULL,
  cancelled_at timestamptz NULL,
  cancelled_by_user_id uuid NULL REFERENCES users(id),
  cancel_reason text NULL,
  refund_amount_idr integer NOT NULL DEFAULT 0 CHECK (refund_amount_idr >= 0),
  refund_status text NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'pending', 'refunded')),
  refunded_at timestamptz NULL,
  refund_note text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_idempotency_key
  ON bookings (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_user_created ON bookings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_trip_status ON bookings (trip_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_status_expires ON bookings (status, expires_at);

CREATE TABLE IF NOT EXISTS booking_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES trips(id),
  vehicle_seat_id uuid NOT NULL REFERENCES vehicle_seats(id),
  passenger_name text NOT NULL,
  price_idr integer NOT NULL CHECK (price_idr >= 0),
  status text NOT NULL CHECK (status IN ('active', 'released')),
  ticket_code text NULL UNIQUE,
  checked_in_at timestamptz NULL,
  checked_in_by_user_id uuid NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_booking_seats_active
  ON booking_seats (trip_id, vehicle_seat_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_booking_seats_booking_id ON booking_seats (booking_id);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('bank_transfer', 'cash')),
  amount_idr integer NOT NULL CHECK (amount_idr >= 0),
  status text NOT NULL CHECK (status IN ('pending', 'verified', 'rejected')),
  proof_file_name text NULL,
  reject_reason text NULL,
  verified_by_user_id uuid NULL REFERENCES users(id),
  verified_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_one_pending_per_booking
  ON payments (booking_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_payments_status_created ON payments (status, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_by_user_id uuid NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL REFERENCES users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS health_probe (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payload text NOT NULL DEFAULT 'probe',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed initial business settings (admin must review before go-live)
INSERT INTO settings (key, value) VALUES
  ('hold_minutes_bank_transfer', '60'),
  ('online_sales_close_minutes', '60'),
  ('max_seats_per_booking', '6'),
  ('cancellation_cutoff_hours', '24'),
  ('refund_percent', '100'),
  ('bank_name', ''),
  ('bank_account_number', ''),
  ('bank_account_holder', ''),
  ('operator_name', ''),
  ('support_contact', '')
ON CONFLICT (key) DO NOTHING;
