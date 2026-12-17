<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { enhance } from '$app/forms';
	import { ShieldCheck, Terminal, Trash2 } from '@lucide/svelte';
	import SuperAdminShell from '#lib/components/super-admin/SuperAdminShell.svelte';
	import { t } from '#lib/i18n/index.ts';

	interface HistoryEntry {
		id: string;
		command: string;
		exitCode: number;
		output: string;
		durationMs: number;
		executedAt: string;
	}

	let { data, form } = $props();
	let commandInput = $state('');
	let running = $state(false);
	let history = $state<HistoryEntry[]>([]);
	let lastProcessedAt = $state('');

	$effect(() => {
		if (form && 'shellResult' in form && form.shellResult) {
			const res = form.shellResult;
			if (res.executedAt !== lastProcessedAt) {
				lastProcessedAt = res.executedAt;
				history = [
					...history,
					{
						id: `${res.executedAt}-${history.length}`,
						command: res.command,
						exitCode: res.exitCode,
						output: res.output,
						durationMs: res.durationMs,
						executedAt: res.executedAt
					}
				];
			}
		}
	});

	function handleQuickCommand(cmd: string) {
		commandInput = cmd;
	}

	function clearBuffer() {
		history = [];
	}
</script>

<svelte:head>
	<title>{t(data.locale, 'superAdmin.shellTitle')} — {t(data.locale, 'app.name')}</title>
</svelte:head>

<SuperAdminShell
	locale={data.locale}
	activePath="/super-admin/shell"
	title={t(data.locale, 'superAdmin.shellTitle')}
	subtitle={t(data.locale, 'superAdmin.shellSubtitle')}
>
	{#snippet headerAction()}
		<button
			type="button"
			onclick={clearBuffer}
			class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
		>
			<Trash2 class="h-4 w-4" aria-hidden="true" />
			<span>{data.locale === 'id' ? 'Bersihkan Layar' : 'Clear Buffer'}</span>
		</button>
	{/snippet}

	<!-- Security Notice & Quick Allowlisted Commands -->
	<div class="rounded-2xl border border-slate-200 bg-white p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<p class="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
				<ShieldCheck class="h-4 w-4 shrink-0" aria-hidden="true" />
				{data.locale === 'id'
					? 'Zero-RCE Sandbox: Tidak mengeksekusi OS shell; semua perintah dicatat ke Audit Log.'
					: 'Zero-RCE Sandbox: No OS shell execution; every command is recorded in the Audit Log.'}
			</p>
		</div>
		<div class="mt-3 flex flex-wrap gap-1.5">
			{#each data.allowlistedCommands as cmd (cmd)}
				<button
					type="button"
					onclick={() => handleQuickCommand(cmd)}
					class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 transition-colors hover:border-[#0066CC]/40 hover:bg-[#EFF6FF] hover:text-[#0066CC]"
				>
					{cmd}
				</button>
			{/each}
		</div>
	</div>

	<!-- Terminal Surface (High-Contrast Dark #0B1220 exclusively for diagnostic console) -->
	<section class="overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1220] text-slate-100 shadow-sm">
		<div class="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-4 py-2.5">
			<div class="flex items-center gap-2 font-mono text-xs font-semibold text-slate-300">
				<Terminal class="h-4 w-4 text-sky-400" aria-hidden="true" />
				<span>nusalaju-sre@root:~$</span>
			</div>
			<span class="font-mono text-[11px] text-slate-400">allowlist-only</span>
		</div>

		<div class="max-h-[460px] min-h-[260px] space-y-4 overflow-y-auto p-4 font-mono text-xs leading-relaxed">
			{#if history.length === 0}
				<p class="text-slate-400">
					{data.locale === 'id'
						? 'Ketik "help" atau klik salah satu perintah di atas lalu tekan Enter untuk memulai diagnostik.'
						: 'Type "help" or click any allowlisted command above and press Enter to start diagnostics.'}
				</p>
			{:else}
				{#each history as entry (entry.id)}
					<div class="space-y-1.5">
						<div class="flex flex-wrap items-center justify-between gap-2 text-sky-300">
							<span>$ {entry.command}</span>
							<span class="text-[11px] {entry.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}">
								exit={entry.exitCode} · {entry.durationMs}ms
							</span>
						</div>
						<pre class="overflow-x-auto whitespace-pre-wrap text-slate-100">{entry.output}</pre>
					</div>
				{/each}
			{/if}
		</div>

		<form
			method="POST"
			action="?/exec"
			use:enhance={({ cancel }) => {
				if (commandInput.trim().toLowerCase() === 'clear') {
					cancel();
					clearBuffer();
					commandInput = '';
					return;
				}
				running = true;
				return async ({ update }) => {
					running = false;
					commandInput = '';
					await update({ reset: false });
				};
			}}
			class="flex items-center gap-2 border-t border-slate-800 bg-[#0F172A] px-4 py-3"
		>
			<span class="font-mono text-sm font-bold text-emerald-400" aria-hidden="true">$</span>
			<label for="shell-command-input" class="sr-only">Diagnostic Command</label>
			<input
				id="shell-command-input"
				name="command"
				type="text"
				required
				autocomplete="off"
				spellcheck="false"
				bind:value={commandInput}
				placeholder={data.locale === 'id' ? 'Ketik perintah (mis. status, db stats, traffic)...' : 'Type command (e.g. status, db stats, traffic)...'}
				class="min-h-[38px] flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none"
			/>
			<button
				type="submit"
				disabled={running}
				class="min-h-[38px] rounded-lg bg-[#0066CC] px-4 font-sans text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
			>
				{running ? '...' : data.locale === 'id' ? 'Jalankan' : 'Run'}
			</button>
		</form>
	</section>
</SuperAdminShell>
