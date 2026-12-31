# Perencanaan Fitur To-Do Harian (Matriks Prioritas 4 Kuadran) & Rebranding Workspace -> Aktivitas - AssistHantu

- **Tanggal:** 2027-01-01 (revisi 3)
- **Status:** Selesai diimplementasikan (siap diuji di lokal)
- **Tujuan:** Mengganti nama modul **Workspace** menjadi **Aktivitas**, dan menambahkan tab **To-Do** harian yang formal, rapi, menggunakan **Matriks Prioritas 4 Kuadran (Eisenhower Matrix)** yang ditentukan otomatis oleh sistem (berdasarkan tingkat kesulitan/penting + deadline) dan bisa dikoreksi manual oleh pengguna — dilengkapi progres `1/9 Selesai` tanpa Level maupun XP.

---

## 1. Penggantian Nama: `Workspace` -> `Aktivitas`

- Semua label `Workspace` di Sidebar Desktop, Bottom Nav HP, halaman **Fitur**, Pencarian Global, dan judul halaman diubah menjadi **Aktivitas**.
- Route URL `/workspace` tetap dipertahankan di belakang layar agar link lama dan notifikasi tidak rusak.
- Susunan tab di halaman **Aktivitas**:

```
[ To-Do ]  [ Notes ]  [ Idea Vault ]  [ Career Tracker ]  [ List Loker ]
```

- **To-Do** menjadi tab pertama (default) saat membuka **Aktivitas**.

---

## 2. Konsep Fitur: To-Do Harian + Matriks Prioritas 4 Kuadran

### 2.1 Kartu Ringkasan Progres Hari Ini
Tampil rapi di bagian atas tab **To-Do**:
- **Progres Hari Ini:** `1 / 9 Selesai` dengan angka besar yang jelas dan progress bar halus (berubah hijau saat `100%`).
- **Konsistensi (Streak) Ringan:** Misalnya `5 hari berturut-turut` + strip 7 hari terakhir (`Sen`–`Min`).
- **Status Tuntas:** Saat semua to-do hari ini selesai (`9/9`), muncul status apresiasi singkat *"Semua tugas hari ini selesai"*.

### 2.2 Penentuan Otomatis 4 Kuadran (Eisenhower Matrix) + Koreksi Manual
Saat pengguna menambah tugas, cukup isi:
- **Judul tugas** (wajib)
- **Tingkat kesulitan / penting** (`Tinggi` / `Sedang` / `Ringan`)
- **Deadline / Tanggal target** (opsional, misal *Hari ini*, *Besok*, atau pilih tanggal)
- **Rutin Harian** (opsional, otomatis muncul lagi tiap hari)
- **Catatan singkat** (opsional)

**Aturan otomatis sistem menentukan kuadran:**

| Kuadran | Kode | Kriteria Otomatis Sistem | Warna / Aksen |
|---|---|---|---|
| **1. Kerjakan Sekarang** *(Penting & Mendesak)* | `do_now` | Tingkat `Tinggi` + deadline <= 2 hari (atau hari ini) | Merah/Rose lembut |
| **2. Jadwalkan** *(Penting, Tidak Mendesak)* | `schedule` | Tingkat `Tinggi` / `Sedang` + deadline > 2 hari atau tanpa deadline | Biru |
| **3. Selesaikan Cepat / Delegasikan** *(Mendesak, Ringan)* | `quick_win` | Tingkat `Ringan` / `Sedang` + deadline <= 2 hari | Kuning/Amber |
| **4. Nanti / Opsional** *(Ringan, Tidak Mendesak)* | `later` | Tingkat `Ringan` + deadline > 2 hari atau tanpa deadline | Abu-abu netral |

- **Bisa dikoreksi user kapan saja:** Di setiap item to-do ada pill kuadran (misal `Kerjakan Sekarang`) yang bisa diketuk untuk memindahkannya ke kuadran lain secara manual. Saat user mengoreksi manual, sistem menyimpan flag `quadrant_manual = true` agar pilihan user tidak tertimpa lagi.
- **Tampilan fleksibel:** Pengguna bisa memilih tampilan **Daftar Terurut** (otomatis urut dari Kuadran 1 -> 4, paling enak di HP) atau **Matriks 4 Kotak (2x2)** (enak dilihat di desktop/tablet).

---

## 3. Rancangan Teknis (Ringkas & Aman)

### Database (Migrasi `0016_daily_todos`, `IF NOT EXISTS`)
1. `daily_todos`:
   - `id`, `user_id` (FK `users`, isolasi ketat per akun)
   - `title` (VARCHAR 200), `note` (TEXT, default `''`)
   - `difficulty` (`'high' | 'medium' | 'low'`, default `'medium'`)
   - `due_date` (DATE, nullable — deadline tugas)
   - `quadrant` (`'do_now' | 'schedule' | 'quick_win' | 'later'`)
   - `quadrant_manual` (BOOLEAN, default `FALSE` — `true` bila dikoreksi manual oleh user)
   - `is_recurring` (BOOLEAN, default `FALSE` — untuk tugas *Rutin Harian*)
   - `todo_date` (DATE — tanggal tampil untuk tugas sekali pakai)
   - `created_at`
2. `daily_todo_logs`:
   - `id`, `user_id`, `todo_id` (FK `daily_todos` ON DELETE CASCADE)
   - `completed_date` (DATE, unik per `(todo_id, completed_date)`)
   - `completed_at` (TIMESTAMPTZ)

### Endpoint API (`/api/v1/todos`)
- `GET /api/v1/todos?date=YYYY-MM-DD`: mengembalikan daftar to-do hari tersebut (sudah diurutkan berdasarkan kuadran 1–4), `completed_count`, `total_count`, `streak_days`, dan ringkasan 7 hari terakhir.
- `POST /api/v1/todos`: tambah to-do baru (sistem otomatis menghitung `quadrant` dari `difficulty` + `due_date`, kecuali user langsung memilih kuadran manual).
- `POST /api/v1/todos/{id}/toggle`: centang / batal centang to-do untuk tanggal tersebut.
- `PATCH /api/v1/todos/{id}`: edit judul/catatan/deadline/kesulitan atau **koreksi kuadran manual** (`quadrant` + `quadrant_manual=true`).
- `DELETE /api/v1/todos/{id}`: hapus (dengan `ConfirmModal`).

### Frontend
- `frontend/src/features/workspace/components/TodoTab.tsx` (komponen baru yang modular):
  - Kartu progres `1 / 9 Selesai` + progress bar + streak & strip 7 hari.
  - Form tambah cepat (judul, tingkat kesulitan, deadline opsional, centang *Rutin Harian*, catatan opsional) + pratinjau kuadran otomatis sebelum disimpan.
  - Toggle tampilan **Daftar** / **Matriks 4 Kuadran (2x2)**.
  - Koreksi kuadran 1 ketukan langsung di tiap item.
- `frontend/src/features/workspace/WorkspacePage.tsx`: pasang tab **To-Do** sebagai tab default + ubah judul menjadi **Aktivitas**.
- `frontend/src/lib/appTemplates.ts`, `frontend/src/lib/customNav.ts`, `frontend/src/features/features/FeaturesPage.tsx`, `frontend/src/components/OnboardingTour.tsx`: perbarui label `Workspace` menjadi **Aktivitas**.

---

## 4. Urutan Pengerjaan (Setelah Disetujui)

1. **Tahap 1:** Migrasi `0016_daily_todos` + router backend `/api/v1/todos` (auto-classifier 4 kuadran, override manual, toggle harian, progres `X/Y`, streak, riwayat 7 hari).
2. **Tahap 2:** Bangun `TodoTab.tsx` (kartu progres `1/9 Selesai`, form tambah + pratinjau kuadran otomatis, toggle tampilan Daftar vs Matriks 2x2, koreksi kuadran manual, hapus dengan `ConfirmModal`).
3. **Tahap 3:** Pasang di `WorkspacePage.tsx` dan ganti label `Workspace` -> **Aktivitas** di seluruh navigasi.
4. **Tahap 4:** Jalankan migrasi di Laragon lokal, verifikasi `compileall` + `tsc -b && vite build`, lalu siap diuji di http://127.0.0.1:5173.
