// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { logger } from '../logger.ts';
import { getRepository } from '../repositories/index.ts';
import { expireStaleSupportTicketsService } from './support.service.ts';

let sweeperTimer: ReturnType<typeof setInterval> | null = null;

export async function runSweeperOnce(): Promise<number> {
	try {
		const expiredBookings = await getRepository().expireStaleBookings();
		if (expiredBookings > 0) {
			logger.info('Sweeper expired stale bookings', { count: expiredBookings });
		}
		const expiredSupport = await expireStaleSupportTicketsService();
		if (expiredSupport > 0) {
			logger.info('Sweeper auto-closed stale CS sessions', { count: expiredSupport });
		}
		return expiredBookings + expiredSupport;
	} catch (err) {
		logger.error('Sweeper run failed (non-fatal)', { error: err });
		return 0;
	}
}

export function startSweeper(intervalMs = 30_000): void {
	if (sweeperTimer) return;
	sweeperTimer = setInterval(() => {
		void runSweeperOnce();
	}, intervalMs);
	sweeperTimer.unref();
	logger.info('Booking & CS session expiry sweeper started', { intervalMs });
}

export function stopSweeper(): void {
	if (sweeperTimer) {
		clearInterval(sweeperTimer);
		sweeperTimer = null;
	}
}
