-- Copyright (C) 2026 Transport Reservation Contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later

-- v1.0.14: Live Chat CS Session Automation (1 active session per customer,
-- 15m queue timeout, 5m resolve confirmation timeout, 2-party agent takeover)

ALTER TABLE support_tickets
	ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
	ADD COLUMN IF NOT EXISTS pending_takeover_by_staff_id UUID REFERENCES users(id) ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS pending_takeover_requested_at TIMESTAMPTZ,
	ADD COLUMN IF NOT EXISTS pending_takeover_reason TEXT;

-- Allow 'system' in closed_by_role for automated timeout closures
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_closed_by_role_check'
	) THEN
		ALTER TABLE support_tickets DROP CONSTRAINT support_tickets_closed_by_role_check;
	END IF;
END $$;

ALTER TABLE support_tickets
	ADD CONSTRAINT support_tickets_closed_by_role_check
	CHECK (closed_by_role IN ('customer', 'staff', 'admin', 'system'));

-- Enforce max 1 active (non-closed) support session per customer atomically
CREATE UNIQUE INDEX IF NOT EXISTS uq_support_one_active_per_user
	ON support_tickets (user_id)
	WHERE status <> 'closed';

-- Index for 15-minute unassigned queue timeout sweeper
CREATE INDEX IF NOT EXISTS idx_support_tickets_queue_timeout
	ON support_tickets (created_at)
	WHERE status = 'open' AND assigned_staff_id IS NULL;

-- Index for 5-minute resolved confirmation timeout sweeper
CREATE INDEX IF NOT EXISTS idx_support_tickets_resolve_timeout
	ON support_tickets (resolved_at)
	WHERE status = 'resolved' AND resolved_at IS NOT NULL;
