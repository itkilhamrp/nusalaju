# Checklist Produksi (`CHECKLIST.md`)

Gunakan daftar periksa ini sebelum membuka akses publik pada server produksi **Nusalaju (`v1.0.26`)**:

- [ ] `DATA_SOURCE=postgres`, `DATABASE_URL`, dan (opsional) `DATABASE_URL_RO` terisi benar di `/etc/nusalaju/app.env`.
- [ ] `DB_PREPARE=false` aktif untuk PgBouncer `pool_mode = transaction`.
- [ ] `SESSION_SECRET` dihasilkan acak dengan `openssl rand -hex 32` dan `/etc/nusalaju/app.env` dilindungi `chmod 600`.
- [ ] Database `nusalaju_db` (dan `nusalaju_db_ro` di PgBouncer bila memakai Patroni HA) sudah aktif dan dapat diakses.
- [ ] `ORIGIN` sesuai URL publik persis (gunakan `https://` di balik Cloudflare Tunnel / reverse proxy TLS beserta `PROTOCOL_HEADER`, `HOST_HEADER`, `ADDRESS_HEADER` agar cookie `Secure`, HSTS, dan kamera QR aktif; lihat `docs/CLOUDFLARE-TUNNEL.md`).
- [ ] Direktori `/var/lib/nusalaju/data/payment-proofs` dimiliki UID/GID `1000:1000` (`node`) dan di-mount dengan suffix `:Z` pada unit Quadlet.
- [ ] Firewall membuka port `3000/tcp` tanpa mengganggu port Zabbix `8080/tcp`.
- [ ] `curl -sS http://127.0.0.1:3000/api/health` mengembalikan `"ok": true` dengan `"version": "v1.0.26"` (detail IP node Patroni hanya tampil bagi sesi `admin`/`super_admin`).
- [ ] Seluruh 6 migrasi PostgreSQL (`001_init.sql` hingga `006_super_admin_role.sql`) telah berhasil diterapkan.
- [ ] Akun **Super Admin** pertama dibuat via `sudo podman exec -it nusalaju node tools/create-admin.mjs --role super_admin` dan akun **Admin** operasional via `--role admin`.
- [ ] Isolasi RBAC diverifikasi: akun `admin` menerima `403` pada `/super-admin`, sedangkan akun `super_admin` dapat membuka seluruh 7 modul `/super-admin/*`.
- [ ] Rekening bank operator (`bank_name`, `bank_account_number`, `bank_account_holder`) diisi di `/admin/settings`.
- [ ] Uji tulis-baca `health_probe` di `/admin/cluster-health` dan **Live Probe** di `/super-admin/database` berhasil.
- [ ] **Mode Pemeliharaan** di `/super-admin/security` dalam keadaan **Nonaktif** sebelum trafik publik masuk.
- [ ] Timer pembaruan otomatis (`podman-auto-update.timer`) atau prosedur upgrade `update-from-release.sh` telah diuji.
- [ ] Backup berkala PostgreSQL (Patroni/pgBackRest) dan direktori `/var/lib/nusalaju/data/payment-proofs` aktif.
