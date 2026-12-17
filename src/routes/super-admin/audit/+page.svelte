<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Download, FileText, Search } from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	let { data } = $props();

	const quickFilters = [
		{ label: 'Semua', value: '' },
		{ label: 'SQL Query', value: 'super_admin.db_query' },
		{ label: 'Shell Exec', value: 'super_admin.shell_exec' },
		{ label: 'Session Revoke', value: 'super_admin.session_revoked' },
		{ label: 'User Role', value: 'admin.user_updated' }
	];
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.auditTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/audit"
	title={t(data.locale, 'superAdmin.auditTitle')}
	subtitle={t(data.locale, 'superAdmin.auditSubtitle')}
>
	{#snippet headerAction()}
		<a
			href={`/api/super-admin/audit/export?format=csv${data.filterAction ? `&action=${encodeURIComponent(data.filterAction)}` : ''}`}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 no-underline hover:bg-slate-50"
		>
			<Download class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
			<span>CSV</span>
		</a>
		<a
			href={`/api/super-admin/audit/export?format=json${data.filterAction ? `&action=${encodeURIComponent(data.filterAction)}` : ''}`}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0066CC] px-3.5 text-sm font-semibold text-white no-underline hover:opacity-95"
		>
			<Download class="h-4 w-4" aria-hidden="true" />
			<span>JSON</span>
		</a>
	{/snippet}
	<!-- Filter Bar -->
	<section class="rounded-2xl border border-slate-200 bg-white p-4">
		<form method="GET" class="flex flex-wrap items-center gap-2">
			<div class="relative min-w-[220px] flex-1">
				<Search class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
				<label for="audit-action-filter" class="sr-only">Filter Action</label>
				<input
					id="audit-action-filter"
					name="action"
					type="text"
					value={data.filterAction}
					placeholder={data.locale === 'id' ? 'Filter berdasarkan nama aksi (mis. super_admin.db_query)...' : 'Filter by action name (e.g. super_admin.db_query)...'}
					class="min-h-[40px] w-full rounded-xl border border-slate-300 pr-3 pl-9 text-sm text-slate-900 focus:border-[#0066CC]"
				/>
			</div>
			<button
				type="submit"
				class="min-h-[40px] rounded-xl bg-[#0066CC] px-4 text-sm font-semibold text-white hover:opacity-95"
			>
				{data.locale === 'id' ? 'Terapkan' : 'Filter'}
			</button>
		</form>

		<div class="mt-3 flex flex-wrap gap-1.5">
			{#each quickFilters as f (f.label)}
				<a
					href={f.value ? `/super-admin/audit?action=${encodeURIComponent(f.value)}` : '/super-admin/audit'}
					class="rounded-lg border px-2.5 py-1 text-xs font-semibold no-underline transition-colors {data.filterAction ===
					f.value
						? 'border-[#0066CC] bg-[#0066CC] text-white'
						: 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}"
				>
					{f.label}
				</a>
			{/each}
		</div>
	</section>

	<!-- Audit Table -->
	<section class="rounded-2xl border border-slate-200 bg-white p-5">
		<div class="flex items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-base font-bold text-slate-900">
				<FileText class="h-4 w-4 text-[#0066CC]" aria-hidden="true" />
				{data.locale === 'id' ? 'Rekam Jejak Audit' : 'Audit Trail'}
			</h2>
			<span class="text-xs font-semibold text-slate-500 tabular-nums">
				{data.logsPage.total} {data.locale === 'id' ? 'entri' : 'entries'}
			</span>
		</div>

		{#if data.logsPage.items.length === 0}
			<p class="mt-4 text-sm text-slate-500">
				{data.locale === 'id' ? 'Tidak ada entri audit yang cocok.' : 'No matching audit entries found.'}
			</p>
		{:else}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full min-w-[680px] border-collapse text-left text-xs">
					<thead>
						<tr class="border-b border-slate-200 text-slate-500">
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Waktu' : 'Timestamp'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Aksi' : 'Action'}</th>
							<th class="py-2 pr-3 font-semibold">{data.locale === 'id' ? 'Entitas' : 'Entity'}</th>
							<th class="py-2 font-semibold">Metadata</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-100 font-mono">
						{#each data.logsPage.items as log (log.id)}
							<tr>
								<td class="py-2.5 pr-3 text-slate-600 tabular-nums whitespace-nowrap">
									{new Date(log.createdAt).toLocaleString(data.locale === 'id' ? 'id-ID' : 'en-US')}
								</td>
								<td class="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">{log.action}</td>
								<td class="py-2.5 pr-3 text-slate-700 whitespace-nowrap">{log.entityType}:{log.entityId}</td>
								<td class="max-w-[320px] truncate py-2.5 text-slate-600" title={JSON.stringify(log.metadata)}>
									{JSON.stringify(log.metadata)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</SuperAdminShell>
