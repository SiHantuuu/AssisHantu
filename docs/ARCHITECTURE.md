# ARCHITECTURE — Technical Architecture, Database Schema & VPS Deployment

> Dokumen ini menjawab: **DI MANA & DENGAN APA** sistem dibangun (tech stack, struktur folder, skema PostgreSQL, trigger, environment variables, keamanan, dan deployment VPS).
> - Fitur & acceptance criteria: `docs/PRD.md`
> - Kontrak endpoint, rumus bisnis & cron jobs: `docs/API_AND_INTEGRATIONS.md`
> - Aturan tampilan & PWA iOS: `docs/UI_UX_PWA.md`

---

## 1. Tech Stack

| Layer | Teknologi | Catatan Teknis |
| :--- | :--- | :--- |
| **Frontend (Static PWA)** | React 19 + Vite + TypeScript (strict) + Tailwind CSS v4 + `vite-plugin-pwa` | Build statis disajikan Nginx; Service Worker custom (`injectManifest`) untuk Web Push iOS |
| **Frontend State & Data** | `react-router-dom` v7, `@tanstack/react-query` v5, `zustand` v5 | Server state di TanStack Query; client state di Zustand |
| **Frontend UI & Chart** | `lucide-react`, `recharts` (keuangan), `lightweight-charts` (saham), `date-fns` | Semua nominal memakai `tabular-nums` & format `id-ID` |
| **Backend API & Worker** | Python 3.12 + FastAPI + SQLAlchemy 2.0 (async/sync) + Alembic + `APScheduler` | Single process FastAPI dengan lifespan APScheduler (timezone `Asia/Jakarta`) |
| **Integrasi Backend** | `yfinance`, `httpx`, `icalendar`, `recurring-ical-events`, `caldav`, `pywebpush`, AI Vision SDK (Gemini/OpenAI) + fallback EasyOCR | Semua external call wajib memiliki `timeout` & `try/except` |
| **Database** | PostgreSQL 16 (`postgres:16-alpine`) | PL/pgSQL Trigger wajib untuk konsistensi `wallets.balance` |
| **Hosting VPS** | Docker Compose (`db` + `backend`) + Nginx Host (Static React + Reverse Proxy + SSL Certbot) | HTTPS wajib via DuckDNS / `<IP>.nip.io` untuk iOS PWA & Web Push |

---

## 2. Struktur Direktori Monorepo

```text
AssistHantu/
├── docs/
│   ├── README.md                 # Peta dokumen & urutan baca AI
│   ├── AI_RULES.md               # Aturan kerja, konvensi & verification gate
│   ├── PRD.md                    # Spesifikasi fitur & acceptance criteria
│   ├── ARCHITECTURE.md           # Tech stack, DB schema, trigger, env & VPS
│   ├── API_AND_INTEGRATIONS.md   # Kontrak API, rumus algoritma & cron jobs
│   ├── UI_UX_PWA.md              # Design system, layout & iOS PWA spec
│   └── TASKS.md                  # Checklist eksekusi bertahap (Phase 0–8)
├── docker-compose.yml
├── .env.example
├── nginx/
│   └── assist-hantu.conf
├── frontend/
│   ├── public/                   # PWA Icons (192, 512, maskable) & apple-touch-icon.png (180x180)
│   ├── src/
│   │   ├── api/                  # HTTP client (fetch/axios wrapper + auth interceptor) & QueryClient
│   │   ├── components/           # Shared UI (Skeleton, EmptyState, ErrorState, Modal, PrivacyBlur, PinLock, BottomNav, Sidebar, QuickActionSheet)
│   │   ├── features/
│   │   │   ├── auth/             # login, pin-lock
│   │   │   ├── dashboard/        # bento grid home
│   │   │   ├── money/            # wallets, transactions, budgets, subscriptions, goals, debts, split-bill, fixed-investments, receipt-scan, reports
│   │   │   ├── stocks/           # watchlist, price alerts, lightweight-charts
│   │   │   ├── calendar/         # yahoo events + period tracker
│   │   │   ├── notes/            # markdown editor, tags, search
│   │   │   ├── ideas/            # kanban & list view
│   │   │   └── settings/         # PIN, Yahoo Cal, Push notifications, theme
│   │   ├── lib/                  # formatters (formatIDR, formatDate), utils
│   │   ├── stores/               # authStore, uiStore (theme, privacyBlur, pinLocked)
│   │   ├── sw.ts                 # Custom Service Worker (Web Push + Workbox cache)
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json
└── backend/
    ├── app/
    │   ├── core/                 # config.py, security.py, database.py, exceptions.py
    │   ├── models/               # SQLAlchemy 2.0 ORM models
    │   ├── schemas/              # Pydantic v2 request/response schemas
    │   ├── routers/              # FastAPI routers per modul (/api/v1/...)
    │   ├── services/             # Business logic (money, smart_planner, ocr, stocks, yahoo_cal, period, push)
    │   ├── jobs/                 # APScheduler cron tasks & scheduler setup
    │   └── main.py               # FastAPI app + lifespan (init scheduler + seed defaults)
    ├── alembic/                  # Migrations (termasuk SQL trigger saldo)
    ├── tests/                    # Pytest unit & integration tests
    ├── uploads/                  # Penyimpanan lokal gambar struk (volume-mounted)
    ├── requirements.txt
    └── Dockerfile
```

---

## 3. Skema Database PostgreSQL

> **Aturan Mutlak:** Semua tipe nominal uang menggunakan `NUMERIC(15, 2)`. Semua timestamp menggunakan `TIMESTAMPTZ` (disimpan UTC, diformat ke `Asia/Jakarta` saat tampilan/cron). Dilarang mengubah skema tanpa update dokumen ini dan membuat migrasi Alembic.

### 3.1 System, Auth & Web Push

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    pin_hash TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE push_subscriptions (
    id SERIAL PRIMARY KEY,
    endpoint TEXT UNIQUE NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    device_label VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE app_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- Contoh key standar di app_settings:
-- 'yahoo_calendar' -> {"mode": "ics"|"caldav", "ics_url": "...", "username": "...", "app_password": "..."}
-- 'usd_idr_rate'   -> {"rate": 16200, "updated_at": "2026-01-01T00:00:00Z"}
-- 'period_prefs'   -> {"default_cycle_days": 28, "default_period_days": 5, "pms_reminder_days": 2}
```

### 3.2 Money Management & Wealth

```sql
CREATE TABLE wallets (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('bank', 'ewallet', 'cash')),
    balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
    color VARCHAR(20),
    icon VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE money_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
    icon VARCHAR(50),
    color VARCHAR(20),
    UNIQUE(name, type)
);

CREATE TABLE transactions (
    id SERIAL PRIMARY KEY,
    type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    admin_fee NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (admin_fee >= 0),
    wallet_id INT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    target_wallet_id INT REFERENCES wallets(id) ON DELETE RESTRICT,
    category_id INT REFERENCES money_categories(id) ON DELETE SET NULL,
    is_recurring_salary BOOLEAN DEFAULT FALSE,
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    note TEXT,
    location_name VARCHAR(150),
    latitude NUMERIC(9, 6),
    longitude NUMERIC(9, 6),
    receipt_image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT chk_transfer_target CHECK (
        (type = 'transfer' AND target_wallet_id IS NOT NULL AND target_wallet_id <> wallet_id)
        OR (type <> 'transfer' AND target_wallet_id IS NULL)
    )
);
CREATE INDEX idx_transactions_date ON transactions(transaction_date DESC);
CREATE INDEX idx_transactions_wallet ON transactions(wallet_id);
CREATE INDEX idx_transactions_category ON transactions(category_id);

CREATE TABLE monthly_budgets (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES money_categories(id) ON DELETE CASCADE,
    month_year VARCHAR(7) NOT NULL, -- 'YYYY-MM'
    limit_amount NUMERIC(15, 2) NOT NULL CHECK (limit_amount > 0),
    UNIQUE(category_id, month_year)
);

CREATE TABLE subscriptions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('weekly', 'monthly', 'yearly')),
    next_billing_date DATE NOT NULL,
    wallet_id INT REFERENCES wallets(id) ON DELETE SET NULL,
    category_id INT REFERENCES money_categories(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT TRUE,
    auto_record_expense BOOLEAN DEFAULT TRUE,
    reminder_days_before INT DEFAULT 2,
    last_notified_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE saving_goals (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    target_amount NUMERIC(15, 2) NOT NULL CHECK (target_amount > 0),
    current_amount NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
    deadline DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'paused')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE split_bills (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    total_amount NUMERIC(15, 2) NOT NULL CHECK (total_amount > 0),
    tax_and_fee NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (tax_and_fee >= 0),
    paid_by_wallet_id INT REFERENCES wallets(id) ON DELETE SET NULL,
    transaction_id INT REFERENCES transactions(id) ON DELETE SET NULL,
    bill_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE split_bill_items (
    id SERIAL PRIMARY KEY,
    split_bill_id INT NOT NULL REFERENCES split_bills(id) ON DELETE CASCADE,
    item_name VARCHAR(150) NOT NULL,
    price NUMERIC(15, 2) NOT NULL CHECK (price >= 0),
    assigned_to VARCHAR(100) NOT NULL -- nama orang atau 'Me'
);

CREATE TABLE debts (
    id SERIAL PRIMARY KEY,
    type VARCHAR(20) NOT NULL CHECK (type IN ('receivable', 'payable')), -- 'receivable' (piutang), 'payable' (utang)
    person_name VARCHAR(100) NOT NULL,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    paid_amount NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid')),
    due_date DATE,
    split_bill_id INT REFERENCES split_bills(id) ON DELETE CASCADE,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE fixed_investments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    asset_type VARCHAR(30) NOT NULL CHECK (asset_type IN ('bond', 'deposit', 'gold', 'mutual_fund')),
    principal_amount NUMERIC(15, 2) NOT NULL CHECK (principal_amount > 0),
    annual_yield_percent NUMERIC(6, 3) NOT NULL DEFAULT 0,
    start_date DATE NOT NULL,
    maturity_date DATE,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 3.3 Trigger Konsistensi Saldo (Wajib di Migrasi Alembic)

> **Peringatan:** Saldo `wallets.balance` **hanya** diubah oleh trigger ini. Untuk saldo awal akun baru, buat transaksi `income` dengan kategori `"Saldo Awal"` (atau set awal saat pembuatan wallet sebelum transaksi pertama jika balance = 0).

```sql
CREATE OR REPLACE FUNCTION sync_wallet_balance() RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
        IF OLD.type = 'income' THEN
            UPDATE wallets SET balance = balance - OLD.amount WHERE id = OLD.wallet_id;
        ELSIF OLD.type = 'expense' THEN
            UPDATE wallets SET balance = balance + OLD.amount + OLD.admin_fee WHERE id = OLD.wallet_id;
        ELSIF OLD.type = 'transfer' THEN
            UPDATE wallets SET balance = balance + OLD.amount + OLD.admin_fee WHERE id = OLD.wallet_id;
            IF OLD.target_wallet_id IS NOT NULL THEN
                UPDATE wallets SET balance = balance - OLD.amount WHERE id = OLD.target_wallet_id;
            END IF;
        END IF;
    END IF;

    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
        IF NEW.type = 'income' THEN
            UPDATE wallets SET balance = balance + NEW.amount WHERE id = NEW.wallet_id;
        ELSIF NEW.type = 'expense' THEN
            UPDATE wallets SET balance = balance - NEW.amount - NEW.admin_fee WHERE id = NEW.wallet_id;
        ELSIF NEW.type = 'transfer' THEN
            UPDATE wallets SET balance = balance - NEW.amount - NEW.admin_fee WHERE id = NEW.wallet_id;
            IF NEW.target_wallet_id IS NOT NULL THEN
                UPDATE wallets SET balance = balance + NEW.amount WHERE id = NEW.target_wallet_id;
            END IF;
        END IF;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_transactions_sync_balance
AFTER INSERT OR UPDATE OR DELETE ON transactions
FOR EACH ROW EXECUTE FUNCTION sync_wallet_balance();
```

### 3.4 Stocks, Calendar, Period, Notes & Ideas

```sql
CREATE TABLE stock_watchlist (
    id SERIAL PRIMARY KEY,
    symbol VARCHAR(20) UNIQUE NOT NULL,        -- mis. 'BBCA.JK', 'AAPL'
    display_name VARCHAR(150),
    owned_shares NUMERIC(15, 4) DEFAULT 0,     -- SELALU disimpan dalam satuan lembar saham (1 lot IDX = 100 lembar)
    avg_buy_price NUMERIC(15, 2) DEFAULT 0,    -- harga per lembar dalam mata uang saham
    target_buy_price NUMERIC(15, 2),
    target_sell_price NUMERIC(15, 2),
    notes TEXT,
    alert_enabled BOOLEAN DEFAULT FALSE,
    last_alert_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE stock_price_cache (
    symbol VARCHAR(20) PRIMARY KEY REFERENCES stock_watchlist(symbol) ON DELETE CASCADE,
    current_price NUMERIC(15, 2),
    previous_close NUMERIC(15, 2),
    change_amount NUMERIC(15, 2),
    change_percent NUMERIC(8, 4),
    currency VARCHAR(10),                      -- 'IDR' atau 'USD'
    history_1m JSONB,                          -- [{"time": "YYYY-MM-DD", "open": ..., "high": ..., "low": ..., "close": ...}]
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE calendar_events (
    id SERIAL PRIMARY KEY,
    external_uid VARCHAR(255) UNIQUE,
    source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('yahoo', 'manual')),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    is_all_day BOOLEAN DEFAULT FALSE,
    reminder_days_before INT[] DEFAULT '{1}',
    last_notified_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_calendar_events_start ON calendar_events(start_time ASC);

CREATE TABLE period_cycles (
    id SERIAL PRIMARY KEY,
    start_date DATE NOT NULL UNIQUE,
    end_date DATE,
    flow_intensity VARCHAR(20) CHECK (flow_intensity IN ('light', 'medium', 'heavy')),
    symptoms TEXT[] DEFAULT '{}',
    mood VARCHAR(50),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_period_cycles_start ON period_cycles(start_date DESC);

CREATE TABLE notes (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    tags TEXT[] DEFAULT '{}',
    is_pinned BOOLEAN DEFAULT FALSE,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_notes_fts ON notes USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));

CREATE TABLE ideas (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'exploring', 'in_progress', 'executed', 'archived')),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    tags TEXT[] DEFAULT '{}',
    reference_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE job_applications (
    id SERIAL PRIMARY KEY,
    company_name VARCHAR(150) NOT NULL,
    role_title VARCHAR(150) NOT NULL,
    application_stage VARCHAR(30) NOT NULL DEFAULT 'wishlist' CHECK (application_stage IN ('wishlist', 'applied', 'screening', 'test', 'interview', 'offering', 'accepted', 'rejected', 'ghosted')),
    has_reached_out BOOLEAN NOT NULL DEFAULT FALSE,
    reach_out_date DATE,
    reach_out_channel VARCHAR(50),
    hr_contact VARCHAR(150),
    work_mode VARCHAR(20) CHECK (work_mode IN ('onsite', 'hybrid', 'remote')),
    location VARCHAR(150),
    salary_min NUMERIC(15, 2),
    salary_max NUMERIC(15, 2),
    source VARCHAR(80),
    job_url TEXT,
    applied_date DATE,
    deadline_date DATE,
    next_interview_at TIMESTAMPTZ,
    notes TEXT NOT NULL DEFAULT '',
    screenshot_url TEXT,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_followup_milestone INT NOT NULL DEFAULT 0,
    last_notified_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_job_applications_stage ON job_applications(application_stage);
CREATE INDEX idx_job_applications_ro ON job_applications(has_reached_out);
CREATE INDEX idx_job_applications_activity ON job_applications(last_activity_at DESC);
```

### 3.5 Seed Data Awal (Idempoten saat Startup)

Saat backend pertama kali dijalankan (`app/main.py` lifespan):
1. **Admin User:** Jika tabel `users` kosong, buat 1 akun dari `ADMIN_USERNAME` dan `ADMIN_PASSWORD` di `.env` (hash dengan `bcrypt` / `argon2`).
2. **Default Categories (`money_categories`):** Insert jika belum ada (`ON CONFLICT DO NOTHING`):
   - `income`: `Gaji`, `Bonus`, `Dividen & Bunga`, `Pelunasan Piutang`, `Saldo Awal`, `Lainnya`
   - `expense`: `Makan & Minum`, `Transportasi`, `Belanja`, `Tagihan & Utilitas`, `Langganan`, `Hiburan`, `Kesehatan`, `Bayar Utang`, `Lainnya`

---

## 4. Environment Variables (`.env.example`)

Seluruh konfigurasi wajib dibaca melalui Pydantic `BaseSettings` di `backend/app/core/config.py`.

| Variable | Wajib | Contoh / Default | Keterangan |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Ya | `postgresql+psycopg://postgres:secret@db:5432/assisthantu` | Koneksi PostgreSQL |
| `JWT_SECRET_KEY` | Ya | `<random-64-hex>` | Kunci penandatangan JWT HS256 |
| `JWT_EXPIRE_MINUTES` | Tidak | `43200` (30 hari) | Durasi token sesi (single-user PWA) |
| `ADMIN_USERNAME` | Ya | `owner` | Username awal untuk seed user pertama |
| `ADMIN_PASSWORD` | Ya | `changeme123` | Password awal (hanya dipakai saat tabel `users` kosong) |
| `CORS_ORIGINS` | Ya | `http://localhost:5173,https://myassistant.duckdns.org` | Origin yang diizinkan (comma-separated) |
| `TZ` | Tidak | `Asia/Jakarta` | Timezone default APScheduler & cron |
| `AI_VISION_PROVIDER` | Tidak | `gemini` (`gemini` \| `openai` \| `easyocr`) | Provider OCR struk |
| `AI_VISION_API_KEY` | Tidak | `AIza...` | API Key untuk AI Vision OCR |
| `VAPID_PUBLIC_KEY` | Tidak | `BEl62i...` | Public key Web Push (dikirim ke frontend via `/api/v1/push/vapid-key`) |
| `VAPID_PRIVATE_KEY` | Tidak | `...` | Private key Web Push (hanya di backend) |
| `VAPID_CLAIM_EMAIL` | Tidak | `mailto:owner@example.com` | Subject claim VAPID |
| `YAHOO_CALENDAR_ICS_URL` | Tidak | `https://calendar.yahoo.com/...` | Default URL `.ics` jika tidak diatur via UI |
| `UPLOAD_DIR` | Tidak | `./uploads` | Folder penyimpanan gambar struk |

---

## 5. Keamanan & Autentikasi

- **Single-User JWT:** Login via `POST /api/v1/auth/login` mengembalikan `access_token` (JWT HS256). Semua endpoint `/api/v1/*` kecuali `/auth/login` dan `/health` wajib memvalidasi `Authorization: Bearer <token>`.
- **PIN Lock Opsional:** Hash PIN 4–6 digit disimpan di `users.pin_hash`. Frontend mengunci UI setelah *idle* atau saat aplikasi dibuka kembali jika PIN aktif, lalu memverifikasi via `POST /api/v1/auth/verify-pin`.
- **Upload Struk:** Validasi MIME type (`image/jpeg`, `image/png`, `image/webp`) dan ukuran maksimal `10 MB`. Simpan dengan nama UUID acak di `UPLOAD_DIR` dan sajikan melalui endpoint terautentikasi atau Nginx path terlindungi.

---

## 6. Arsitektur Deployment VPS (Tanpa Beli Domain)

- **HTTPS Wajib untuk iOS PWA & Web Push:** Arahkan subdomain gratis (**DuckDNS** atau `<IP-VPS>.nip.io`) ke IP Publik VPS, lalu aktifkan SSL gratis dengan `certbot --nginx`.
- **Nginx (`nginx/assist-hantu.conf`):**
  - Melayani hasil build statis React (`frontend/dist`) pada `/` dengan fallback `try_files $uri $uri/ /index.html;`.
  - Meneruskan `/api/` ke `http://127.0.0.1:8000` dengan header `X-Real-IP`, `X-Forwarded-For`, dan `client_max_body_size 12M;`.
  - Memastikan `sw.js` dan `manifest.webmanifest` dilayani dengan `Cache-Control: no-cache` agar update PWA langsung terdeteksi iOS Safari.
- **Docker Compose (`docker-compose.yml`):**
  - Service `db`: `postgres:16-alpine`, volume `pgdata:/var/lib/postgresql/data`, bind `127.0.0.1:5432:5432`, healthcheck `pg_isready`.
  - Service `backend`: build `./backend`, depends_on `db` (`service_healthy`), bind `127.0.0.1:8000:8000`, volume `./backend/uploads:/app/uploads`, restart `unless-stopped`.
