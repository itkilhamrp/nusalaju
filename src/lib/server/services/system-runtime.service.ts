// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export interface MaintenanceState {
	enabled: boolean;
	messageId: string;
	messageEn: string;
	updatedAt: string | null;
	updatedByEmail: string | null;
}

const DEFAULT_MESSAGE_ID =
	'Sistem sedang menjalani pemeliharaan terjadwal. Silakan coba kembali beberapa saat lagi.';
const DEFAULT_MESSAGE_EN =
	'The system is currently undergoing scheduled maintenance. Please try again shortly.';

let maintenanceState: MaintenanceState = {
	enabled: false,
	messageId: DEFAULT_MESSAGE_ID,
	messageEn: DEFAULT_MESSAGE_EN,
	updatedAt: null,
	updatedByEmail: null
};

export function getMaintenanceState(): MaintenanceState {
	return { ...maintenanceState };
}

export function setMaintenanceState(input: {
	enabled: boolean;
	messageId?: string;
	messageEn?: string;
	updatedByEmail: string;
}): MaintenanceState {
	maintenanceState = {
		enabled: Boolean(input.enabled),
		messageId: input.messageId?.trim() || maintenanceState.messageId || DEFAULT_MESSAGE_ID,
		messageEn: input.messageEn?.trim() || maintenanceState.messageEn || DEFAULT_MESSAGE_EN,
		updatedAt: new Date().toISOString(),
		updatedByEmail: input.updatedByEmail
	};
	return getMaintenanceState();
}

export function resetMaintenanceStateForTest(): void {
	maintenanceState = {
		enabled: false,
		messageId: DEFAULT_MESSAGE_ID,
		messageEn: DEFAULT_MESSAGE_EN,
		updatedAt: null,
		updatedByEmail: null
	};
}

export function buildMaintenanceResponse(locale: 'id' | 'en', wantsHtml: boolean): Response {
	const state = getMaintenanceState();
	const message = locale === 'id' ? state.messageId : state.messageEn;

	if (!wantsHtml) {
		return new Response(
			JSON.stringify({
				code: 'MAINTENANCE_MODE',
				message,
				retryAfterSeconds: 300
			}),
			{
				status: 503,
				headers: {
					'content-type': 'application/json',
					'retry-after': '300',
					'cache-control': 'no-store'
				}
			}
		);
	}

	const title = locale === 'id' ? 'Pemeliharaan Sistem — Nusalaju' : 'System Maintenance — Nusalaju';
	const heading =
		locale === 'id' ? 'Sistem Sedang Dalam Pemeliharaan' : 'System Under Maintenance';
	const safeMsg = message
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

	const html = `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F2F2F7;color:#0F172A;font-family:system-ui,-apple-system,sans-serif;padding:24px;}
main{max-width:460px;width:100%;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:32px;box-shadow:0 4px 16px rgba(15,23,42,.06);}
h1{margin:0 0 12px;font-size:1.25rem;color:#0F172A;}
p{margin:0 0 20px;line-height:1.6;color:#475569;font-size:.9375rem;}
a{display:inline-block;padding:10px 16px;border-radius:10px;background:#0066CC;color:#fff;text-decoration:none;font-weight:600;font-size:.875rem;}
</style>
</head>
<body>
<main>
<h1>${heading}</h1>
<p>${safeMsg}</p>
<a href="/login">${locale === 'id' ? 'Masuk Super Admin' : 'Super Admin Sign In'}</a>
</main>
</body>
</html>`;

	return new Response(html, {
		status: 503,
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'retry-after': '300',
			'cache-control': 'no-store'
		}
	});
}
