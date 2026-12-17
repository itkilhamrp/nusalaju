# Checklist Produksi (`CHECKLIST.md`)

- [ ] `DATA_SOURCE=postgres`, `DATABASE_URL`, dan (opsional) `DATABASE_URL_RO` terisi benar di `/etc/transport-reservation/app.env`.
- [ ] `DB_PREPARE=false` aktif untuk PgBouncer transaction pooling.
- [ ] `SESSION_SECRET` dihasilkan acak dengan `openssl rand -hex 32` dan file `app.env` dilindungi `chmod 600`.
- [ ] `ORIGIN` sesuai URL publik (gunakan `https://` di belakang reverse proxy TLS agar cookie `Secure` aktif).
- [ ] Direktori `/var/lib/transport-reservation/data/uploads/proofs` dimiliki UID `1000:1000` dan di-mount dengan `:Z`.
- [ ] Firewall membuka port `3000/tcp` tanpa mengganggu port Zabbix `8080/tcp`.
- [ ] `curl -sS http://127.0.0.1:3000/api/health` mengembalikan `"ok": true` dan menampilkan IP node Primary (serta Replica jika `DATABASE_URL_RO` diisi).
- [ ] Akun admin pertama dibuat via `node tools/create-admin.mjs` dengan kata sandi kuat.
- [ ] Rekening bank operator (`bank_name`, `bank_account_number`, `bank_account_holder`) diisi di `/admin/settings`.
- [ ] Uji tulis-baca `health_probe` di `/admin/cluster-health` berhasil.
- [ ] Backup berkala PostgreSQL (Patroni/pgBackRest) dan direktori `/var/lib/transport-reservation/data/uploads/proofs` aktif.
