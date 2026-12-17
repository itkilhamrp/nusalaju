-- Copyright (C) 2026 Transport Reservation Contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later

-- Additive migration for Traveloka-grade Customer Service Live Chat lifecycle:
-- - System event messages (claim, takeover, release, resolve, close, CSAT)
-- - Session closure metadata (closed_by_role, close_reason)
-- - Post-session Customer Satisfaction (CSAT 1-5 star rating & comment)

ALTER TABLE support_tickets
    ADD COLUMN IF NOT EXISTS closed_by_role VARCHAR(16) NULL CHECK (closed_by_role IN ('customer', 'staff', 'admin')),
    ADD COLUMN IF NOT EXISTS close_reason VARCHAR(160) NULL,
    ADD COLUMN IF NOT EXISTS csat_rating SMALLINT NULL CHECK (csat_rating BETWEEN 1 AND 5),
    ADD COLUMN IF NOT EXISTS csat_comment VARCHAR(500) NULL,
    ADD COLUMN IF NOT EXISTS rated_at TIMESTAMPTZ NULL;

ALTER TABLE support_messages
    ADD COLUMN IF NOT EXISTS message_type VARCHAR(16) NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system'));
