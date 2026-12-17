// Copyright (C) 2026 Nusalaju Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-node';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter(),
			compilerOptions: {
				runes: true
			},
			// Strict per-request dual-access CSRF enforcement is handled in src/hooks.server.ts
			// via verifyCsrfOrigin() so LAN HTTP (192.168.130.35:3000) and Cloudflare Tunnel HTTPS
			// work simultaneously while blocking cross-site origins with 403.
			csrf: {
				trustedOrigins: ['*']
			}
		})
	]
});
