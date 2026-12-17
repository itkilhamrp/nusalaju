// Copyright (C) 2026 Transport Reservation Contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Locale } from './types.ts';
import type { SupportCategory } from './support.ts';

export interface SupportFaqItem {
	id: string;
	category: SupportCategory;
	question: string;
	answer: string;
	keywords: string[];
	suggestedSubject: string;
}

export interface SupportFaqPolicy {
	holdMinutes: number;
	cutoffHours: number;
	refundPercent: number;
	maxSeats: number;
	bankName: string;
}

export function buildSupportFaqItems(locale: Locale, policy: SupportFaqPolicy): SupportFaqItem[] {
	const isId = locale === 'id';
	return [
		{
			id: 'payment-proof',
			category: 'payment',
			question: isId
				? 'Bagaimana cara mengunggah bukti transfer dan berapa lama verifikasinya?'
				: 'How do I upload my transfer receipt and how long does verification take?',
			answer: isId
				? `Buka menu Pesanan Saya lalu pilih kode booking Anda. Transfer nominal persis ke rekening resmi ${policy.bankName} dalam ${policy.holdMinutes} menit sejak pemesanan dibuat, lalu unggah foto/screenshot bukti (JPG/PNG/WebP maks. 5 MB). Petugas memverifikasi secara FIFO dan e-ticket QR terbit otomatis begitu disetujui.`
				: `Open My Bookings and select your booking code. Transfer the exact amount to the official ${policy.bankName} account within ${policy.holdMinutes} minutes of booking, then upload your receipt photo/screenshot (JPG/PNG/WebP up to 5 MB). Staff verify transfers in FIFO order and your QR e-ticket is issued immediately upon approval.`,
			keywords: ['transfer', 'bukti', 'bayar', 'verifikasi', 'payment', 'receipt', 'bank', 'hold'],
			suggestedSubject: isId
				? 'Konfirmasi verifikasi bukti transfer pembayaran'
				: 'Payment transfer receipt verification inquiry'
		},
		{
			id: 'cancel-refund',
			category: 'refund',
			question: isId
				? 'Bagaimana aturan pembatalan pesanan dan pengembalian dana (refund)?'
				: 'What is the cancellation and refund policy?',
			answer: isId
				? `Pesanan yang belum dibayar dapat dibatalkan langsung tanpa potongan. Untuk pesanan yang sudah terkonfirmasi, pembatalan mandiri tersedia hingga ${policy.cutoffHours} jam sebelum keberangkatan dengan pengembalian dana sebesar ${policy.refundPercent}%. Jika lewat batas waktu, ajukan tiket bantuan dengan kode booking Anda.`
				: `Unpaid bookings can be cancelled immediately at no cost. Confirmed bookings support self-service cancellation up to ${policy.cutoffHours} hours before departure with a ${policy.refundPercent}% refund. Past the cutoff window, please submit a support ticket with your booking code.`,
			keywords: ['batal', 'cancel', 'refund', 'dana', 'kembali', 'uang', 'potongan'],
			suggestedSubject: isId
				? 'Bantuan status pembatalan & refund dana'
				: 'Cancellation & refund status assistance'
		},
		{
			id: 'checkin-qr',
			category: 'checkin',
			question: isId
				? 'Bagaimana cara check-in di terminal, stasiun, atau pelabuhan?'
				: 'How do I check in at the terminal, station, or port?',
			answer: isId
				? 'Tunjukkan e-boarding pass QR code dari halaman Tiket Saya (boleh dari layar HP atau hasil cetak PDF) kepada petugas keberangkatan minimal 30 menit sebelum jadwal berangkat. Jika kamera QR sedang tidak tersedia, petugas juga dapat memasukkan kode tiket 12 karakter atau kode booking 8 karakter secara langsung.'
				: 'Show your QR e-boarding pass from My Tickets (on your phone screen or printed PDF) to boarding staff at least 30 minutes before departure. Staff can also check you in using your 12-character ticket code or 8-character booking code.',
			keywords: ['check-in', 'checkin', 'qr', 'tiket', 'boarding', 'kode', 'scan'],
			suggestedSubject: isId
				? 'Kendala e-tiket QR atau check-in keberangkatan'
				: 'E-ticket QR or boarding check-in issue'
		},
		{
			id: 'passenger-correction',
			category: 'schedule',
			question: isId
				? 'Apakah bisa mengubah nama penumpang atau jadwal keberangkatan?'
				: 'Can I correct a passenger name or change my departure schedule?',
			answer: isId
				? `Maksimal ${policy.maxSeats} kursi dapat dipesan per transaksi. Untuk koreksi salah ketik nama penumpang atau permintaan penjadwalan ulang sebelum keberangkatan, buat tiket bantuan di bawah dengan melampirkan kode booking dan nama penumpang yang benar agar petugas loket dapat membantu.`
				: `Up to ${policy.maxSeats} seats can be booked per order. For passenger name typo corrections or rescheduling requests prior to departure, submit a support ticket below with your booking code and corrected details so our desk team can assist.`,
			keywords: ['nama', 'ubah', 'ganti', 'jadwal', 'reschedule', 'penumpang', 'kursi', 'seat'],
			suggestedSubject: isId
				? 'Permintaan koreksi data penumpang / jadwal'
				: 'Passenger name correction or schedule change request'
		},
		{
			id: 'account-password',
			category: 'account',
			question: isId
				? 'Bagaimana cara mengganti kata sandi atau memperbarui profil akun?'
				: 'How do I change my password or update my account profile?',
			answer: isId
				? 'Masuk ke menu Akun Saya di pojok kanan atas, lalu pilih tab Profil untuk memperbarui nama/nomor telepon atau tab Keamanan & Kata Sandi untuk mengganti kata sandi (minimal 8 karakter). Seluruh sesi lain otomatis diamankan setelah penggantian kata sandi.'
				: 'Open Account from the top-right menu, then use the Profile tab to update your name/phone or the Security & Password tab to change your password (minimum 8 characters). Active sessions are protected automatically after a password update.',
			keywords: ['akun', 'password', 'sandi', 'profil', 'login', 'masuk', 'account'],
			suggestedSubject: isId
				? 'Bantuan akses akun atau pembaruan profil'
				: 'Account access or profile update assistance'
		},
		{
			id: 'walkin-counter',
			category: 'other',
			question: isId
				? 'Apakah tiket bisa dibeli tunai langsung di loket?'
				: 'Can I buy tickets in cash at the departure counter?',
			answer: isId
				? 'Ya. Petugas loket dapat menerbitkan tiket tunai secara langsung (walk-in) dan memberikan e-boarding pass QR yang sah seketika tanpa perlu menunggu verifikasi transfer.'
				: 'Yes. Counter staff can issue walk-in cash tickets directly and provide a verified QR e-boarding pass immediately without waiting for transfer verification.',
			keywords: ['loket', 'tunai', 'cash', 'offline', 'walk-in', 'counter'],
			suggestedSubject: isId
				? 'Pertanyaan layanan loket & keberangkatan'
				: 'Counter service & departure inquiry'
		}
	];
}

export function filterSupportFaqItems(
	items: SupportFaqItem[],
	query: string,
	categoryFilter: SupportCategory | ''
): SupportFaqItem[] {
	const q = query.trim().toLowerCase();
	return items.filter((item) => {
		if (categoryFilter && item.category !== categoryFilter) return false;
		if (!q) return true;
		return (
			item.question.toLowerCase().includes(q) ||
			item.answer.toLowerCase().includes(q) ||
			item.keywords.some((k) => k.toLowerCase().includes(q))
		);
	});
}
