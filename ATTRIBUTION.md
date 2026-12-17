<!-- Copyright (C) 2026 Transport Reservation Contributors -->
<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# Atribusi Fotografi Asli — Nusalaju Transport Reservation

Seluruh foto latar belakang hero pada halaman utama (`/`) dan pencarian (`/search`) di `static/images/hero/` adalah **fotografi dunia nyata (non-AI)** yang bersumber dari **Wikimedia Commons** dengan lisensi terbuka Creative Commons, dioptimalkan secara lokal ke format WebP responsif (`768w` dan `1600w`) demi performa Core Web Vitals (LCP/CLS) dan kepatuhan *Content Security Policy* (`img-src 'self'`). Foto-foto ini ditampilkan dalam animasi crossfade mulus 6 detik tanpa indikator slideshow dan menghormati preferensi sistem `prefers-reduced-motion: reduce`.

| Slide | Berkas Lokal | Judul Sumber Wikimedia Commons | Fotografer / Kontributor | Lisensi | Tautan Sumber |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `static/images/hero/slide-1-{768,1600}.webp` | `File:Bakauheni Port.jpg` | Ratno (Wikimedia Commons) | CC BY-SA 4.0 | <https://commons.wikimedia.org/wiki/File:Bakauheni_Port.jpg> |
| **2** | `static/images/hero/slide-2-{768,1600}.webp` | `File:CC 201 77 18 + Argo Merbabu (27), Semarang Tawang Station, 2025 (01).jpg` | Kontributor Wikimedia Commons | CC BY-SA 4.0 | <https://commons.wikimedia.org/wiki/File:CC_201_77_18_%2B_Argo_Merbabu_(27),_Semarang_Tawang_Station,_2025_(01).jpg> |
| **3** | `static/images/hero/slide-3-{768,1600}.webp` | `File:Mount Bromo at sunrise, showing its volcanoes and Mount Semeru (background).jpg` | Kontributor Wikimedia Commons | CC BY-SA | <https://commons.wikimedia.org/wiki/File:Mount_Bromo_at_sunrise,_showing_its_volcanoes_and_Mount_Semeru_(background).jpg> |
| **4** | `static/images/hero/slide-4-{768,1600}.webp` | `File:Jalan Tol Serpong–Balaraja.jpg` | RasyaAbhirama13 (Wikimedia Commons) | CC BY-SA 4.0 | <https://commons.wikimedia.org/wiki/File:Jalan_Tol_Serpong%E2%80%93Balaraja.jpg> |

Perubahan yang diterapkan pada berkas lokal hanya berupa pemotongan rasio aspek `16:9` (*cropping*) dan kompresi WebP untuk efisiensi pengiriman di jaringan seluler dan desktop.
