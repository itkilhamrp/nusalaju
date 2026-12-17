-- Copyright (C) 2026 Transport Reservation Contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later

-- 006_super_admin_role.sql: Additive, idempotent role expansion for `super_admin` (PostgreSQL 18)

ALTER TABLE users
	DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
	ADD CONSTRAINT users_role_check
	CHECK (role IN ('customer', 'staff', 'admin', 'super_admin'));

ALTER TABLE support_messages
	DROP CONSTRAINT IF EXISTS support_messages_sender_role_check;

ALTER TABLE support_messages
	ADD CONSTRAINT support_messages_sender_role_check
	CHECK (sender_role IN ('customer', 'staff', 'admin', 'super_admin'));

ALTER TABLE support_tickets
	DROP CONSTRAINT IF EXISTS support_tickets_closed_by_role_check;

ALTER TABLE support_tickets
	ADD CONSTRAINT support_tickets_closed_by_role_check
	CHECK (closed_by_role IN ('customer', 'staff', 'admin', 'super_admin', 'system'));
