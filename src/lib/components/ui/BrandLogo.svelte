<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

<script lang="ts">
	interface Props {
		variant?: 'light' | 'dark';
		size?: 'sm' | 'md';
	}

	let { variant = 'light', size = 'md' }: Props = $props();
</script>

<span class="inline-flex min-w-0 items-center gap-2">
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 36 36"
		fill="none"
		aria-hidden="true"
		class="{size === 'sm' ? 'h-7 w-7' : 'h-8 w-8'} shrink-0"
	>
		<rect
			width="36"
			height="36"
			rx="10"
			fill={variant === 'dark' ? '#0066CC' : '#0066CC'}
		/>
		<!-- Stylized directional route wing + horizon dot (Nusalaju mark) -->
		<path
			d="M8.5 23.5L15.2 12.2C15.8 11.2 17.2 11.2 17.8 12.2L20.8 17.4L24.2 11.8C24.8 10.8 26.2 10.8 26.8 11.8L28.5 14.7"
			stroke="#FFFFFF"
			stroke-width="2.6"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<path
			d="M9.5 24.5H25.5"
			stroke="#FFFFFF"
			stroke-opacity="0.45"
			stroke-width="2"
			stroke-linecap="round"
		/>
		<circle cx="27.2" cy="23.5" r="3.2" fill="#F97316" />
	</svg>
	<span
		class="truncate font-extrabold tracking-tight {size === 'sm'
			? 'text-[1rem]'
			: 'text-[1.125rem]'} {variant === 'dark' ? 'text-white' : 'text-[#0B1F3A]'}"
	>
		Nusa<span class={variant === 'dark' ? 'text-[#38BDF8]' : 'text-[#0066CC]'}>laju</span>
	</span>
</span>
