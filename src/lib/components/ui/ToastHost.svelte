<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	import { Toast } from 'konsta/svelte';

	interface Props {
		opened: boolean;
		message: string;
		tone?: 'info' | 'error';
	}

	let { opened, message, tone = 'info' }: Props = $props();
</script>

<Toast {opened} position="center" class={tone === 'error' ? 'bg-rose-700 text-white' : ''}>
	<div class="text-[0.9375rem] font-medium">{message}</div>
</Toast>
