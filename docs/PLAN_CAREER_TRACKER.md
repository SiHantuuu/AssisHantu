# PLAN_CAREER_TRACKER — Rencana Modul Career & Job Application Tracker (+ Reach Out, Follow-Up 7/14 Hari & OCR Screenshot)

> **Tujuan:** Menambahkan modul pelacak karier dan lamaran kerja (*Career Tracker*) agar pengguna bisa memantau perusahaan mana saja yang sudah **Reach Out (RO)** atau belum, melacak tahap lamaran, melihat **berapa hari sejak dibuat / terakhir di-update**, menerima **notifikasi otomatis 1 minggu (7 hari) & 2 minggu (14 hari)** untuk follow-up, serta membaca screenshot lowongan via **OCR / AI Vision**.

---

## 1. Fitur Utama (Functional Requirements)

1. **Tracking Perusahaan, Lowongan & Status Reach Out (RO):**
   - Catat nama perusahaan, posisi/role, sumber info (`LinkedIn`, `Glints`, `JobStreet`, `Karir BUMN`, `Instagram`, `Referral`, `Lainnya`), lokasi, mode kerja (`onsite`, `hybrid`, `remote`), kisaran gaji, tautan lamaran, catatan, tanggal melamar, deadline pendaftaran, dan jadwal interview berikutnya.
   - **Pelacakan Reach Out (RO — Di-Reach Out / Ada Update Perusahaan):**
     - Flag **`has_reached_out`** (**Sudah Di-RO** vs **Belum Di-RO** — menandai apakah HR/perusahaan sudah menghubungi atau memberi kabar update), tanggal kabar (`reach_out_date`), kontak/nama HR atau Recruiter (`hr_contact`), dan media kabar (`Email`, `WhatsApp`, `LinkedIn`, `Telepon`).
     - Tombol cepat 1-tap di kartu untuk menandai **"Ada Kabar / RO"** atau **"Follow-Up"** (otomatis memperbarui `last_activity_at` dan me-reset timer pengingat).
2. **Tahap Lamaran (`application_stage`):**
   - `wishlist` (Belum Apply) → `applied` (Sudah Apply) → `screening` (CV/Admin) → `test` (Psikotes/Technical) → `interview` (HR/User) → `offering` → `accepted` / `rejected` / `ghosted`.
3. **Pelacakan Durasi Hari (Aging Tracker):**
   - Backend menghitung dan mengirimkan secara otomatis pada setiap item:
     - `days_since_created`: berapa hari sejak perusahaan/lowongan dimasukkan.
     - `days_since_updated`: berapa hari sejak terakhir di-update / ada aktivitas (`last_activity_at`).
   - Indikator warna otomatis di kartu:
     - **Hijau / Netral (`< 7 hari`):** Baru dibuat / baru di-update.
     - **Kuning / Amber (`7–13 hari`):** *1 Minggu+ — Waktunya Follow-Up / RO!*
     - **Merah / Rose (`>= 14 hari`):** *2 Minggu+ Tanpa Kabar — Follow-Up Ulang / Ghosted?*
4. **Notifikasi Web Push Otomatis (1 Minggu & 2 Minggu + Deadline/Interview):**
   - Cron job `send_career_reminders` (harian `08:30` WIB) untuk lamaran yang masih aktif (`application_stage NOT IN ('accepted', 'rejected', 'ghosted')`):
     - **Milestone 7 Hari (1 Minggu):** Jika `days_since_updated >= 7` dan `last_followup_milestone < 7` → kirim Web Push *"1 Minggu Tanpa Update: [Perusahaan] ([Posisi]) — waktunya follow-up / reach out!"* lalu set `last_followup_milestone = 7`.
     - **Milestone 14 Hari (2 Minggu):** Jika `days_since_updated >= 14` dan `last_followup_milestone < 14` → kirim Web Push *"2 Minggu Tanpa Update: [Perusahaan] ([Posisi]) — cek kabar HR atau perbarui status."* lalu set `last_followup_milestone = 14`.
     - **Deadline & Interview:** Pengingat H-2 sebelum `deadline_date` (jika masih `wishlist`) dan H-1 sebelum `next_interview_at`.
   - Setiap kali user meng-update status, menandai **RO**, atau menekan tombol **Follow-Up**, `last_activity_at` diperbarui ke `NOW()` dan `last_followup_milestone` di-reset ke `0`.
5. **Scan Screenshot Lowongan (OCR / AI Vision):**
   - Unggah screenshot loker (LinkedIn, IG, JobStreet, WhatsApp, dll.) → backend mengekstrak nama perusahaan, posisi, lokasi, mode kerja, gaji, kontak HR/email (jika tertera), deadline, dan ringkasan kualifikasi → tampilkan **modal review yang bisa diedit** sebelum disimpan.
   - Wajib memiliki **fallback input manual** jika `AI_VISION_API_KEY` belum diisi atau proses OCR gagal/timeout.
6. **Ringkasan KPI & Filter Cepat:**
   - Kartu KPI ringkas di atas halaman: **Total**, **Belum RO**, **Sudah RO**, **Perlu Follow-Up (7h+)**, dan **Interview**.
   - Filter cepat: pencarian perusahaan/posisi, filter **Status RO** (`Semua` | `Belum RO` | `Sudah RO`), filter **Tahap Lamaran**, dan filter **Perlu Follow-Up (`>= 7 hari`)**.

---

## 2. Skema Database PostgreSQL (Migrasi Alembic `0002_career_tracker`)

> Sesuai `docs/AI_RULES.md`, penambahan tabel wajib memperbarui `docs/ARCHITECTURE.md` dan dibuatkan file migrasi Alembic baru.

```sql
CREATE TABLE job_applications (
    id SERIAL PRIMARY KEY,
    company_name VARCHAR(150) NOT NULL,
    role_title VARCHAR(150) NOT NULL,
    application_stage VARCHAR(30) NOT NULL DEFAULT 'wishlist'
        CHECK (application_stage IN (
            'wishlist', 'applied', 'screening', 'test',
            'interview', 'offering', 'accepted', 'rejected', 'ghosted'
        )),
    has_reached_out BOOLEAN NOT NULL DEFAULT FALSE,
    reach_out_date DATE,
    reach_out_channel VARCHAR(50),          -- 'LinkedIn', 'Email', 'WhatsApp', 'Referral'
    hr_contact VARCHAR(150),                -- Nama/kontak HR atau recruiter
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
    last_followup_milestone INT NOT NULL DEFAULT 0,  -- 0, 7, atau 14 (reset ke 0 saat di-update)
    last_notified_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_job_applications_stage ON job_applications(application_stage);
CREATE INDEX idx_job_applications_ro ON job_applications(has_reached_out);
CREATE INDEX idx_job_applications_activity ON job_applications(last_activity_at DESC);
```

---

## 3. Kontrak API REST (`/api/v1/career`)

Semua endpoint dilindungi `Authorization: Bearer <token>`.

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/career/applications` | Filter `?q=&stage=&has_reached_out=true\|false&needs_followup=true`. Mengembalikan `{ items (termasuk days_since_created & days_since_updated), summary: { total, reached_out, not_reached_out, needs_followup_7d, interview } }` |
| `POST` | `/career/applications` | Tambah perusahaan/lowongan baru |
| `PATCH` | `/career/applications/{id}` | Update status lamaran, toggle `has_reached_out` (RO), catatan, jadwal interview, dll. Otomatis memperbarui `last_activity_at = NOW()` dan mereset `last_followup_milestone = 0` |
| `POST` | `/career/applications/{id}/touch` | Aksi cepat *"Catat Follow-Up / Baru Cek"* untuk memperbarui `last_activity_at = NOW()` & reset `last_followup_milestone = 0` tanpa perlu ubah field lain |
| `DELETE` | `/career/applications/{id}` | Hapus catatan lamaran |
| `POST` | `/career/scan-screenshot` | Multipart `file` (`image/jpeg`, `image/png`, `image/webp`, maks. 10 MB) → simpan ke `UPLOAD_DIR` & ekstrak AI Vision JSON |

### Kontrak JSON Output OCR (`/career/scan-screenshot`)
```json
{
  "company_name": "PT Contoh Teknologi",
  "role_title": "Backend Engineer",
  "work_mode": "hybrid",
  "location": "Jakarta Selatan",
  "salary_min": 10000000,
  "salary_max": 15000000,
  "source": "LinkedIn",
  "hr_contact": "hr@contoh.co.id",
  "deadline_date": "2026-12-20",
  "notes": "Ringkasan kualifikasi utama dari screenshot...",
  "screenshot_url": "/uploads/<uuid>.png",
  "ocr_status": "success",
  "message": null
}
```
Jika `AI_VISION_API_KEY` kosong atau gagal, kembalikan `ocr_status: "failed"` beserta `screenshot_url` agar frontend menampilkan banner fallback dan langsung membuka form manual.

---

## 4. Penempatan UI & UX Mobile-First

- **Lokasi Navigasi:** Tab ke-3 di halaman **`Workspace`** (`/workspace` → `Notes` | `Idea Vault` | **`Career`**) agar Bottom Navigation Bar 5 tab di mobile tetap bersih.
- **Struktur Halaman Career Tracker:**
  1. **Header & Aksi Cepat:** Tombol **`Scan SS (OCR)`** dan **`+ Tambah Perusahaan`**.
  2. **KPI Ringkas (Grid 2x2 di mobile, 4 kolom di desktop):** Total Perusahaan, Belum RO, Sudah RO, dan Perlu Follow-Up (`7h+`).
  3. **Search & Filter Chips:** Pencarian cepat + filter chip `Semua`, `Belum RO`, `Sudah RO`, `Follow-Up 7h+`, dan filter tahap lamaran.
  4. **Kartu Lamaran (Mobile-Friendly):**
     - Nama perusahaan & posisi + badge jelas **`Sudah RO`** (emerald) atau **`Belum RO`** (amber/zinc).
     - Badge durasi hari: **`Dibuat Xh lalu • Update Yh lalu`** (otomatis kuning jika `>= 7 hari`, merah jika `>= 14 hari`).
     - Tombol cepat langsung di kartu:
       - Toggle **`Tandai RO`** (jika belum RO)
       - Tombol **`Follow-Up`** (reset timer 7/14 hari)
       - Dropdown ubah tahap lamaran (`wishlist` → `applied` → `interview` → dst.)
  5. **Modal Scan Screenshot:** Upload foto SS loker → review & edit hasil ekstraksi OCR → simpan ke Career Tracker.

---

## 5. Rencana Perubahan File & Langkah Eksekusi

### Backend
1. `backend/app/models/productivity.py` & `backend/app/models/__init__.py` — Tambah ORM model `JobApplication`.
2. `backend/alembic/versions/0002_career_tracker.py` — Migrasi Alembic untuk tabel `job_applications` + index.
3. `backend/app/schemas/career.py` — Pydantic request/response schemas (termasuk `days_since_created`, `days_since_updated`) & OCR response schema.
4. `backend/app/services/career_ocr.py` — Service upload validasi MIME/10 MB + AI Vision (Gemini/OpenAI) dengan graceful fallback manual.
5. `backend/app/routers/career.py` & `backend/app/main.py` — CRUD endpoints `/api/v1/career/*` + `/touch`.
6. `backend/app/jobs/scheduler.py` — Tambah cron job `send_career_reminders` (harian `08:30` WIB) untuk notifikasi **1 minggu (7 hari)**, **2 minggu (14 hari)**, deadline H-2, & interview H-1.
7. `backend/tests/test_career_tracker.py` — Pytest CRUD, filter RO, perhitungan `days_since_created`/`days_since_updated`, milestone notifikasi 7 & 14 hari, serta fallback OCR.

### Frontend
8. `frontend/src/features/workspace/components/CareerTrackerTab.tsx` — Halaman Career Tracker lengkap (KPI, filter RO & follow-up, kartu dengan badge hari & tombol 1-tap RO/Follow-Up, modal tambah/edit, modal Scan SS OCR).
9. `frontend/src/features/workspace/WorkspacePage.tsx` — Tambahkan tab ke-3 `Career`.
10. `docs/ARCHITECTURE.md` & `docs/API_AND_INTEGRATIONS.md` — Sinkronisasi skema DB, endpoint, dan jadwal cron job baru.

---

## 6. Verification Gate
- `alembic upgrade head` berhasil bersih pada PostgreSQL.
- `pytest -v` seluruh suite (termasuk `test_career_tracker.py`) lulus 100%.
- `npx tsc --noEmit && npm run build` pada `frontend/` lulus tanpa error.
