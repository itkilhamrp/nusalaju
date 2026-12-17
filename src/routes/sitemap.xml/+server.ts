// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RequestHandler } from './$types';
import { getEffectiveRequestOrigin } from '#lib/server/security/csrf.ts';

const PUBLIC_PATHS = [
	{ path: '/', changefreq: 'daily', priority: '1.0' },
	{ path: '/search', changefreq: 'hourly', priority: '0.9' },
	{ path: '/search?mode=bus', changefreq: 'daily', priority: '0.8' },
	{ path: '/search?mode=shuttle', changefreq: 'daily', priority: '0.8' },
	{ path: '/search?mode=train', changefreq: 'daily', priority: '0.8' },
	{ path: '/search?mode=ferry', changefreq: 'daily', priority: '0.8' },
	{ path: '/guide', changefreq: 'weekly', priority: '0.7' },
	{ path: '/support', changefreq: 'weekly', priority: '0.7' }
] as const;

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export const GET: RequestHandler = async ({ request, url }) => {
	const origin = getEffectiveRequestOrigin(request, url);
	const entries = PUBLIC_PATHS.map(
		(entry) =>
			`  <url>\n    <loc>${escapeXml(`${origin}${entry.path}`)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
	).join('\n');

	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
