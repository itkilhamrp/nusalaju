# Pemecahan Masalah (`TROUBLESHOOTING.md`)

## 1. Error `prepared statement "..." already exists` di PostgreSQL / PgBouncer

**Penyebab**: `DB_PREPARE=true` saat terhubung ke PgBouncer mode `transaction` pooling.
**Solusi**: Pastikan `DB_PREPARE=false` pada `/etc/transport-reservation/app.env`, lalu restart layanan:
```bash
sudo systemctl restart transport-reservation
```

## 2. Error CSRF `Cross-site POST form submissions are forbidden`

**Penyebab**: Nilai `ORIGIN` di `app.env` tidak cocok dengan URL yang dibuka di browser (mis. berbeda protokol `http`/`https`, IP, atau port).
**Solusi**: Samakan `ORIGIN` dengan URL akses sebenarnya (contoh `ORIGIN=http://192.168.130.35:3000` atau `ORIGIN=https://tiket.domain.id`) lalu restart layanan.

## 3. Izin Ditolak (Permission Denied) saat Unggah Bukti Pembayaran di AlmaLinux 9.9

**Penyebab**: SELinux atau kepemilikan direktori `/var/lib/transport-reservation/data` tidak sesuai UID `1000` (`node`).
**Solusi**:
```bash
sudo chown -R 1000:1000 /var/lib/transport-reservation/data
```
Pastikan volume di file Quadlet memakai suffix `:Z` (`Volume=/var/lib/transport-reservation/data:/app/data:Z`).

## 4. Port 3000 Bentrok atau Tidak Dapat Diakses dari Jaringan

Periksa layanan yang memakai port 3000 dan aturan `firewalld` (Zabbix tetap aman di port `8080`):
```bash
sudo ss -tlnp | grep 3000
sudo firewall-cmd --list-ports
```

## 5. Melihat Log Aplikasi di AlmaLinux 9.9

```bash
sudo journalctl -u transport-reservation -f --no-pager
```
