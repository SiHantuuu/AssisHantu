# AssistHantu — Personal Assistant & Wealth PWA

Aplikasi asisten pribadi, pelacak karier, & pengelolaan keuangan *self-hosted* berbasis PWA (React 19 + FastAPI + PostgreSQL 16).

## Dokumentasi Lengkap
Seluruh spesifikasi, arsitektur, kontrak API, dan roadmap ada di folder [docs/](docs/README.md).

## Menjalankan di Lokal (Development)
1. Salin `backend/.env.example` menjadi `backend/.env` dan sesuaikan kredensialnya.
2. Backend:
   ```bash
   cd backend
   python -m venv .venv
   # aktifkan venv, lalu:
   pip install -r requirements.txt
   alembic upgrade head
   uvicorn app.main:app --reload --port 8000
   ```
3. Frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Deployment VPS Privat via Tailscale (Direkomendasikan — Zero Public Ports)
1. Aktifkan **MagicDNS** dan **HTTPS Certificates** di Tailscale Admin Console (`https://login.tailscale.com/admin/dns`).
2. Di VPS Ubuntu:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up --hostname=assisthantu
   ```
3. Build frontend statis (`cd frontend && npm ci && npm run build`) dan jalankan backend + DB (`docker compose up -d --build`).
4. Pasang `nginx/assist-hantu.conf` ke `/etc/nginx/sites-available/assist-hantu`, aktifkan symlink, lalu jalankan:
   ```bash
   sudo tailscale serve --bg http://127.0.0.1:8080
   ```
5. Buka `https://assisthantu.<tailnet-anda>.ts.net` di Safari iPhone (dengan Tailscale aktif) → **Share → Add to Home Screen**.
