<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Inbox } from '@lucide/svelte';

	interface Props {
		message: string;
	}

	let { message }: Props = $props();
</script>

<div class="flex flex-col items-center justify-center rounded-2xl border border-black/10 bg-white px-6 py-10 text-center">
	<Inbox class="mb-3 h-8 w-8 text-[#6B7280]" aria-hidden="true" />
	<p class="max-w-md text-[0.9375rem] text-[#4B5563]">{message}</p>
</div>
