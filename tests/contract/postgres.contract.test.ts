// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe } from 'vitest';
import { createPostgresRepository } from '#lib/server/repositories/postgres/index.ts';
import { runRepositoryContractSuite } from './suite.ts';

const hasPostgres = Boolean(process.env.DATABASE_URL && process.env.DATA_SOURCE === 'postgres');

if (hasPostgres) {
	runRepositoryContractSuite('PostgresRepository', async () => createPostgresRepository());
} else {
	describe.skip('Repository Contract Suite (PostgresRepository — DATABASE_URL not set)', () => {});
}
