# PLAN_TAILSCALE_DEPLOYMENT — Rencana Hosting Privat VPS via Tailscale (Tanpa DuckDNS, 100% Support iPhone PWA & Web Push)

> **Tujuan:** Mengganti pendekatan domain publik (DuckDNS + Certbot + port 80/443 terbuka) dengan **Tailscale Private VPN + MagicDNS + Tailscale Serve HTTPS** agar server jauh lebih aman (*zero public ports*), tetap mendukung **iPhone Safari PWA (Add to Home Screen)**, **Web Push Notifications**, dan **Firebase Google Login**.

---

## 1. Apakah iPhone Bisa Menerima PWA & Web Push Lewat Tailscale?

**YA, bisa 100%!** Bahkan lebih aman dan lebih praktis daripada DuckDNS + Certbot:

1. **HTTPS Asli yang Dipercaya Safari iPhone (`*.ts.net`):**
   - Tailscale memiliki fitur gratis **MagicDNS + HTTPS Certificates** yang otomatis menerbitkan sertifikat SSL **Let's Encrypt** resmi untuk domain privatmu, mis. `https://assisthantu.<tailnet-anda>.ts.net`.
   - Karena sertifikatnya resmi (bukan *self-signed*), Safari iPhone menganggapnya *Secure Context* penuh sehingga **Service Worker**, **Add to Home Screen (PWA)**, dan **Web Push iOS 16.4+** langsung berjalan tanpa error.
2. **Notifikasi Web Push Tetap Masuk ke Lock Screen iPhone:**
   - Alur Web Push: `VPS Backend (APScheduler)` → `Apple Push Notification Service (APNs)` → `iPhone`.
   - Artinya, selama VPS punya koneksi internet keluar, notifikasi tagihan H-2, alert saham, siklus haid, dan follow-up Career 7/14 hari **tetap masuk ke iPhone** meskipun aplikasi sedang ditutup (iPhone hanya perlu Tailscale aktif saat membuka aplikasinya).
3. **Zero Public Ports (Keamanan Maksimal):**
   - Firewall VPS (`ufw`) bisa menutup seluruh port masuk (`80`, `443`, `5432`, `8000`) dari internet publik. Server tidak terlihat oleh scanner/bot internet.

---

## 2. Arsitektur Jaringan Baru (VPS + Tailscale Serve)

```text
[iPhone / Laptop (Tailscale App)]
        │  (Encrypted WireGuard Tunnel — HTTPS https://assisthantu.<tailnet>.ts.net)
        ▼
[Tailscale Serve di VPS]  (Auto SSL Let's Encrypt, tanpa Certbot manual!)
        │  proxy ke http://127.0.0.1:8080
        ▼
[Nginx Host di VPS (listen 127.0.0.1:8080)]
   ├── /      ──► frontend/dist (Static React PWA + sw.js no-cache)
   └── /api/  ──► http://127.0.0.1:8000 (Docker: FastAPI + APScheduler)
                       │
                       ▼
                  127.0.0.1:5432 (Docker: PostgreSQL 16)
```

---

## 3. Cara Berbagi ke Teman (2 Opsi Fleksibel)

| Opsi | Cara Kerja | Kelebihan | Cocok Untuk |
| :--- | :--- | :--- | :--- |
| **Opsi 1: Tailscale Share Machine** *(Direkomendasikan)* | Di Tailscale Admin Console, klik **Share** pada node VPS → kirim link undangan ke teman. Teman install app Tailscale gratis di HP-nya. | **100% privat**, zero port publik, teman hanya bisa akses mesin VPS itu saja (tidak bisa lihat perangkat rumahmu yang lain). | Lingkaran kecil teman dekat / keluarga. |
| **Opsi 2: Tailscale Funnel** | Jalankan `tailscale funnel --bg 8080` di VPS. | Teman **tidak perlu install Tailscale**; tetap dapat HTTPS `*.ts.net` gratis tanpa beli domain & tanpa buka port firewall VPS. | Jika teman malas install aplikasi VPN tambahan (kombinasikan dengan `ALLOWED_EMAILS` Firebase Auth!). |

---

## 4. Langkah Setup (VPS & iPhone)

### A. Aktifkan MagicDNS & HTTPS di Tailscale Admin
1. Buka https://login.tailscale.com/admin/dns
2. Pastikan **MagicDNS** dalam keadaan **Enabled**.
3. Di bagian bawah halaman DNS, klik **Enable HTTPS** (agar Tailscale bisa menerbitkan sertifikat Let's Encrypt otomatis untuk `*.ts.net`).

### B. Setup di VPS Ubuntu
1. Install Tailscale di VPS & login:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up --hostname=assisthantu
   ```
2. Jalankan Docker Compose (`db` + `backend`) dan build `frontend/dist`.
3. Pasang `nginx/assist-hantu.conf` yang hanya mendengarkan di **`127.0.0.1:8080`** (tidak terekspos ke publik).
4. Aktifkan **Tailscale Serve** (cukup 1 baris perintah, otomatis HTTPS + auto-renew):
   ```bash
   sudo tailscale serve --bg http://127.0.0.1:8080
   ```
   Cek URL aktif dengan `tailscale serve status` → akan muncul `https://assisthantu.<tailnet-anda>.ts.net`.
5. Kunci Firewall VPS (opsional tapi sangat disarankan):
   ```bash
   sudo ufw default deny incoming
   sudo ufw allow in on tailscale0
   sudo ufw enable
   ```

### C. Setup di iPhone
1. Install aplikasi **Tailscale** dari App Store dan login.
2. Aktifkan toggle VPN Tailscale di iPhone (bisa aktifkan *On-Demand* di iOS agar otomatis nyambung).
3. Buka **Safari** → kunjungi `https://assisthantu.<tailnet-anda>.ts.net`.
4. Ketuk tombol **Share → Add to Home Screen**.
5. Buka ikon **AssistHantu** dari Home Screen → masuk ke **Settings → Aktifkan Notifikasi Push** → klik **Kirim Uji Notifikasi** untuk memastikan push masuk ke lock screen!

---

## 5. Penyesuaian Konfigurasi Proyek yang Diperlukan

1. **`nginx/assist-hantu.conf`:**
   - Ubah `listen 80;` menjadi `listen 127.0.0.1:8080;` (hanya lokal untuk Tailscale Serve) dan pertahankan header `X-Forwarded-Proto https;`.
2. **`.env`:**
   - Tambahkan URL Tailscale ke `CORS_ORIGINS`, mis.:
     `CORS_ORIGINS=http://localhost:5173,https://assisthantu.<tailnet-anda>.ts.net`
3. **Firebase Console (jika digabung dengan `PLAN_MULTIUSER_FIREBASE_AUTH.md`):**
   - Tambahkan `assisthantu.<tailnet-anda>.ts.net` ke **Authentication → Settings → Authorized domains**.
4. **Dokumentasi (`docs/ARCHITECTURE.md` & `README.md`):**
   - Perbarui bagian deployment VPS agar menjadikan **Tailscale Serve** sebagai metode rekomendasi utama (menggantikan DuckDNS + Certbot).
