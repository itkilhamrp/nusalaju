// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { runMigrations } from '../src/lib/server/db/migrations.ts';

export { runMigrations };

const isDirectRun =
	typeof process.argv[1] === 'string' &&
	(process.argv[1].endsWith('migrate.ts') || process.argv[1].endsWith('migrate.mjs'));

if (isDirectRun) {
	runMigrations()
		.then((applied) => {
			if (applied.length === 0) {
				console.log('Migrations up to date (0 new migrations applied).');
			} else {
				console.log(`Applied ${applied.length} migration(s): ${applied.join(', ')}`);
			}
			process.exit(0);
		})
		.catch((err) => {
			console.error('Migration failed:', err instanceof Error ? err.message : String(err));
			process.exit(1);
		});
}
