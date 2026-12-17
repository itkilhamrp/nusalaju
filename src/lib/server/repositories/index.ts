// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getEnv } from '../config/env.ts';
import type { AppRepository } from './types.ts';
import { createMemoryRepository } from './memory/index.ts';
import { createPostgresRepository } from './postgres/index.ts';

let singletonRepo: AppRepository | null = null;

export function getRepository(): AppRepository {
	if (!singletonRepo) {
		const env = getEnv();
		singletonRepo =
			env.DATA_SOURCE === 'postgres' ? createPostgresRepository() : createMemoryRepository();
	}
	return singletonRepo;
}

export function resetRepositoryCache(): void {
	singletonRepo = null;
}
