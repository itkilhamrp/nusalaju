// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createMemoryRepository } from '#lib/server/repositories/memory/index.ts';
import { runRepositoryContractSuite } from './suite.ts';

runRepositoryContractSuite('MemoryRepository', async () => createMemoryRepository());
