-- Copyright (C) 2026 Transport Reservation Contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later

-- v1.0.15: Support Attribution History & Requeue Timer Reset
-- Preserves prior agent attribution when a ticket is released back to queue
-- and resets the 15-minute queue SLA timer via queued_at instead of created_at.

ALTER TABLE support_tickets
	ADD COLUMN IF NOT EXISTS first_claimed_at TIMESTAMPTZ,
	ADD COLUMN IF NOT EXISTS last_handled_by_staff_id UUID REFERENCES users(id) ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS queued_at TIMESTAMPTZ;

-- Backfill existing rows safely and idempotently
UPDATE support_tickets
SET queued_at = created_at
WHERE queued_at IS NULL;

UPDATE support_tickets
SET last_handled_by_staff_id = assigned_staff_id
WHERE assigned_staff_id IS NOT NULL AND last_handled_by_staff_id IS NULL;

UPDATE support_tickets
SET first_claimed_at = updated_at
WHERE assigned_staff_id IS NOT NULL AND first_claimed_at IS NULL;

ALTER TABLE support_tickets
	ALTER COLUMN queued_at SET DEFAULT now(),
	ALTER COLUMN queued_at SET NOT NULL;

-- Replace created_at queue index with queued_at index for accurate requeue SLA timeouts
DROP INDEX IF EXISTS idx_support_tickets_queue_timeout;
CREATE INDEX IF NOT EXISTS idx_support_tickets_queue_timeout
	ON support_tickets (queued_at)
	WHERE status = 'open' AND assigned_staff_id IS NULL;

-- Support fast reporting/filtering by last handler attribution
CREATE INDEX IF NOT EXISTS idx_support_tickets_last_handler
	ON support_tickets (last_handled_by_staff_id)
	WHERE last_handled_by_staff_id IS NOT NULL;
