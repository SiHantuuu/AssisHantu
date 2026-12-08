# Rencana Migrasi & Deployment AssistHantu ke Server Sendiri (GitHub + Docker + Tailscale)

Dokumen ini adalah panduan perencanaan menyeluruh (**dari nol hingga live + update rutin + backup**) untuk memindahkan **AssistHantu** dari laptop ke server pribadi (VPS Linux / Mini PC / Home Server) menggunakan **GitHub**, **Docker Compose**, dan **Tailscale Serve**.

---

## 1. Arsitektur Target (Paling Praktis & Aman)

Seluruh aplikasi dibungkus ke dalam **3 container Docker** yang berjalan di jaringan lokal server, tanpa membuka port `80`/`443` ke internet publik:

```text
[iPhone / Laptop (Tailscale App)]
        │  HTTPS otomatis (*.ts.net) terenkripsi WireGuard
        ▼
[Tailscale Serve di Server]  ──▶  http://127.0.0.1:8080
                                         │
                        ┌────────────────┴────────────────┐
                        │        Docker Compose           │
                        │                                 │
                        │  1. web (Nginx + Frontend Dist) │
                        │     ├─ /         → React PWA    │
                        │     ├─ /api/     → backend:8000 │
                        │     └─ /uploads/ → backend:8000 │
                        │                                 │
                        │  2. backend (FastAPI + Cron +   │
                        │              RapidOCR)          │
                        │     └─ volume: ./backend/uploads│
                        │                                 │
                        │  3. db (PostgreSQL 16 Alpine)   │
                        │     └─ volume: pgdata           │
                        └─────────────────────────────────┘
```

### Keunggulan Skema Ini
- **Tidak perlu install Node.js, Python, atau PostgreSQL manual di server** — cukup Docker + Tailscale.
- **Tidak perlu beli domain / DuckDNS / Certbot** — Tailscale Serve memberi HTTPS resmi (`https://<nama-server>.tailxxxx.ts.net`) yang valid untuk **iPhone PWA & Web Push**.
- **Super aman (Zero Public Exposure)** — Firewall VPS (UFW) bisa menutup seluruh port masuk; hanya perangkat di jaringan Tailscale Anda (dan teman yang Anda undang) yang bisa membuka aplikasi.
- **Update dari GitHub cukup 1 perintah** (`git pull && docker compose up -d --build`).

---

## 2. Tahap 0 — Persiapan di Laptop & GitHub (Sebelum Pindah)

1. **Pastikan file rahasia TIDAK ikut ter-push ke GitHub**:
   - Cek `.gitignore` agar `.env`, `backend/.env`, `frontend/.env`, `backend/uploads/*`, dan file JSON service account tidak pernah masuk commit.
   - Jika `.env` terlanjur ter-push ke repo publik, segera ubah repo jadi **Private** dan ganti `JWT_SECRET_KEY`, `POSTGRES_PASSWORD`, serta `AI_VISION_API_KEY`.
2. **Rencana Penambahan Docker untuk Frontend + Nginx (sebelum deploy)**:
   - Saat ini `docker-compose.yml` baru berisi `db` + `backend`.
   - Sebelum pindah ke server, disarankan menambahkan:
     - `frontend/Dockerfile` (multi-stage: `node:20-alpine` build `npm run build` dengan `ARG VITE_FIREBASE_*` → salin `dist/` ke `nginx:alpine`).
     - Service `web` di `docker-compose.yml` yang bind ke `127.0.0.1:8080:80` dan meneruskan `/api/` serta `/uploads/` ke `http://backend:8000`.
     - Script `deploy.sh` di root repo untuk update otomatis 1 baris.
   - *(Opsional)* Jika ingin langsung jalan tanpa mengubah Docker, Anda juga bisa tetap memakai `docker-compose.yml` yang ada (`db` + `backend`) dan menjalankan Nginx di host Linux (sesuai `nginx/assist-hantu.conf`). Namun **full 3 container Docker** jauh lebih bersih dan mudah dipindah-pindah server.

---

## 3. Tahap 1 — Setup Awal Server (Ubuntu 22.04 / 24.04 atau Debian 12)

### 3.1 Update OS & Firewall Dasar
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ufw
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw enable
```

### 3.2 Install Docker & Docker Compose Plugin
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

### 3.3 Install & Hubungkan Tailscale
```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh
```
- Buka link login yang muncul, masuk dengan akun Tailscale Anda.
- Di **Tailscale Admin Console → DNS**, aktifkan **MagicDNS** dan **HTTPS Certificates**.
- Catat domain server Anda, misalnya: `https://assisthantu-vps.tail12345.ts.net`.

---

## 4. Tahap 2 — Ambil Kode dari GitHub & Konfigurasi `.env`

### 4.1 Clone Repository (Pakai SSH Deploy Key — Aman untuk Repo Private)
```bash
ssh-keygen -t ed25519 -C "assisthantu-server" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```
- Salin output public key ke **GitHub Repo → Settings → Deploy keys → Add deploy key** (cukup Read-only).
- Lalu clone:
```bash
mkdir -p ~/apps && cd ~/apps
git clone git@github.com:<username>/<nama-repo>.git AssistHantu
cd AssistHantu
```

### 4.2 Buat & Isi File `.env` Produksi
```bash
cp .env.example .env
nano .env
```
Variabel wajib yang perlu diisi di `.env` server:

| Variabel | Contoh Nilai Produksi |
| --- | --- |
| `POSTGRES_PASSWORD` | Password acak kuat (minimal 24 karakter) |
| `DATABASE_URL` | `postgresql+psycopg://postgres:<POSTGRES_PASSWORD>@db:5432/assisthantu` |
| `JWT_SECRET_KEY` | Generate baru: `openssl rand -hex 32` |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Akun cadangan lokal |
| `CORS_ORIGINS` | `https://<nama-server>.tailxxxx.ts.net` |
| `TZ` | `Asia/Jakarta` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Pasangan VAPID key Anda |
| `VAPID_CLAIM_EMAIL` | `mailto:emailanda@gmail.com` |
| `AI_VISION_API_KEY` | Gemini API Key (opsional; jika kosong pakai RapidOCR + heuristik) |
| `FIREBASE_PROJECT_ID` | `assisthantu` |
| `ALLOWED_EMAILS` | `emailanda@gmail.com,emailteman@gmail.com` *(kosongkan jika bebas)* |
| `VITE_FIREBASE_*` | 6 variabel config Web SDK Firebase Anda |

---

## 5. Tahap 3 — Jalankan Docker & Migrasi Database

```bash
cd ~/apps/AssistHantu
docker compose up -d --build
```

Jalankan migrasi Alembic di dalam container backend:
```bash
docker compose exec backend alembic upgrade head
```

Cek status semua container dan log:
```bash
docker compose ps
docker compose logs -f --tail=50 backend
```
Pastikan status `db` = `healthy`, `backend` = `Application startup complete.`, dan `web` = `Up`.

---

## 6. Tahap 4 — Aktifkan HTTPS Privat via Tailscale Serve & Firebase Domain

1. **Publish ke Tailscale Serve**:
   ```bash
   sudo tailscale serve --bg http://127.0.0.1:8080
   tailscale serve status
   ```
2. **Daftarkan Domain ke Firebase Console** *(Wajib agar Login Google jalan di server)*:
   - Buka **Firebase Console → Authentication → Settings → Authorized domains**.
   - Klik **Add domain** → masukkan `<nama-server>.tailxxxx.ts.net` (tanpa `https://`).
3. **Akses dari iPhone / Laptop**:
   - Aktifkan aplikasi **Tailscale** di iPhone.
   - Buka Safari → `https://<nama-server>.tailxxxx.ts.net`.
   - Ketuk **Share → Add to Home Screen** → buka dari Home Screen → login Google → aktifkan **Notifikasi Web Push** di halaman **Settings**.

---

## 7. Tahap 5 — Migrasi Data Lama dari Laptop (Opsional)

Jika ingin membawa data transaksi, dompet, catatan, atau lamaran kerja yang sudah ada di PostgreSQL laptop ke server:

1. **Export di Laptop (Windows)**:
   ```powershell
   pg_dump -h 127.0.0.1 -U postgres -d assisthantu --clean --if-exists -f assisthantu_backup.sql
   ```
2. **Kirim ke Server (via Tailscale SCP)**:
   ```powershell
   scp assisthantu_backup.sql user@<nama-server>:~/apps/AssistHantu/
   scp -r backend\uploads\* user@<nama-server>:~/apps/AssistHantu/backend/uploads/
   ```
3. **Import ke Container PostgreSQL di Server**:
   ```bash
   cat assisthantu_backup.sql | docker compose exec -T db psql -U postgres -d assisthantu
   docker compose exec backend alembic upgrade head
   ```

---

## 8. Tahap 6 — Auto-Deploy CI/CD (Push GitHub → Server Otomatis Update)

File workflow sudah tersedia di `.github/workflows/ci-cd.yml` dan script server di `deploy.sh`. Setiap kali Anda `git push` ke branch `main`:
1. **Job `check`**: Menjalankan `tsc --noEmit`, `npm run build`, dan pengecekan syntax Python (`compileall`). Jika ada error, deploy dibatalkan otomatis.
2. **Job `deploy`**: Menghubungkan runner GitHub Actions ke jaringan Tailscale privat Anda menggunakan `tailscale/github-action@v3`, lalu menjalankan `bash deploy.sh` via SSH di server Anda (`git pull`, `docker compose up -d --build`, `alembic upgrade head`).

### Cara Setup Secrets CI/CD (Cukup 1 Kali)

1. **Siapkan Tailscale OAuth Client (untuk runner GitHub Actions)**:
   - Di **Tailscale Admin Console → Access Controls (ACL)**, tambahkan `tagOwners` untuk `tag:ci`:
     ```json
     "tagOwners": {
       "tag:ci": ["autogroup:admin"]
     }
     ```
   - Di **Tailscale Admin Console → Settings → OAuth clients → Generate OAuth client**, centang scope **Devices: Write** dengan tag `tag:ci`, lalu salin `Client ID` dan `Client Secret`.

2. **Siapkan SSH Key Khusus CI/CD di Server**:
   ```bash
   ssh-keygen -t ed25519 -C "github-ci" -f ~/.ssh/id_github_ci -N ""
   cat ~/.ssh/id_github_ci.pub >> ~/.ssh/authorized_keys
   cat ~/.ssh/id_github_ci
   ```

3. **Masukkan 6 Secrets ke GitHub Repo → Settings → Secrets and variables → Actions**:

   | Nama Secret | Isi |
   | --- | --- |
   | `TS_OAUTH_CLIENT_ID` | Client ID OAuth dari Tailscale |
   | `TS_OAUTH_SECRET` | Client Secret OAuth dari Tailscale |
   | `SERVER_TAILSCALE_HOST` | Hostname MagicDNS / IP Tailscale server (mis. `assisthantu-vps.tail12345.ts.net`) |
   | `SERVER_USER` | Username Linux di server (mis. `ubuntu` atau `root`) |
   | `SERVER_SSH_KEY` | Isi private key `~/.ssh/id_github_ci` |
   | `SERVER_APP_DIR` | *(Opsional)* Path folder app, default `~/apps/AssistHantu` |

### 8.2 Update Manual & Backup Database Otomatis Setiap Hari (02:00 WIB)
Jika ingin update manual langsung di server:
```bash
cd ~/apps/AssistHantu && bash deploy.sh
```
Tambahkan cron backup di host server (`crontab -e`):
```cron
0 2 * * * mkdir -p /home/$USER/backups && docker exec assisthantu-db pg_dump -U postgres assisthantu | gzip > /home/$USER/backups/assisthantu_$(date +\%F).sql.gz && find /home/$USER/backups -name "*.sql.gz" -mtime +14 -delete
```
Backup otomatis tersimpan terkompresi selama 14 hari terakhir dan file lama dihapus otomatis agar disk tidak penuh.

---

## 9. Checklist Verifikasi Setelah Live
- [ ] `https://<nama-server>.tailxxxx.ts.net` terbuka dengan gembok HTTPS hijau (tanpa peringatan SSL).
- [ ] Login Google berhasil & membuat akun terisolasi di PostgreSQL.
- [ ] Halaman **Calendar** → tombol **Muat Libur & Peringatan** menyimpan data ke DB.
- [ ] Halaman **Stocks** → IHSG, USD/IDR, dan 951 Emiten IDX tampil normal.
- [ ] Halaman **Settings** → **Aktifkan Notifikasi Push** & **Kirim Uji Notifikasi** masuk ke iPhone PWA.
- [ ] Backup cron harian aktif dan teruji.
