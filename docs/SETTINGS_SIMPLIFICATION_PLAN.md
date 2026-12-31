# Perencanaan Simplifikasi Settings & Pemisahan Tools/Love - AssistHantu

- **Tanggal:** 2027-01-01
- **Status:** Selesai diimplementasikan (siap diuji di lokal)
- **Tujuan:**
  1. Memisahkan **For Relationship (Love)** agar tidak dianggap bagian dari **Tools**.
  2. Memfokuskan halaman **Tools** hanya untuk alat bantu utilitas (seperti **Watermark KTP**), sementara **Ekspor & Impor CSV** tetap di **Settings**.
  3. Menyederhanakan halaman **Settings** agar tidak terasa penuh, tidak banyak sub-kotak bersarang, dan mudah dipahami dalam sekali lihat.

---

## 1. Pemisahan Tools, For Relationship (Love), dan Settings

| Halaman / Menu | Sebelumnya | Setelah Disederhanakan |
|---|---|---|
| **For Relationship (Love)** (`/relationship`) | Masuk di dalam kartu `/tools` dan grup sidebar `Tools & Alat Lokal` | Berdiri sendiri sebagai modul pribadi di sidebar (grup `Pribadi` atau sejajar modul utama) & `Menu Cepat`, terpisah dari Tools |
| **Tools** (`/tools`) | Berisi Love, Watermark KTP, dan Ekspor/Impor CSV | Khusus alat utilitas (saat ini: **Watermark KTP (Lokal)**, siap ditambah alat utilitas lain nanti) |
| **Settings > Data** | Ekspor/Impor CSV + tautan Ruang Bersama | Tetap fokus pada **Ekspor CSV / Backup JSON** dan **Impor Mutasi CSV** (Ruang Bersama tetap di Love) |

---

## 2. Masalah di Halaman Settings Saat Ini

1. **Terlalu banyak tingkatan pembungkus:** Tab sudah ada, tetapi di dalam tab masih ada heading grup + `CollapsibleSection` yang harus diklik lagi satu per satu (`Template`, `Fitur Aktif`, `Tampilan`, `Tombol Aksi Cepat`), ditambah tombol `Buka Semua / Tutup Semua`.
2. **Bagian Notifikasi sangat panjang:** Banyak form angka (jam harian, tanggal rekap, H-5 langganan, persen saham, jam saham, toggle loker) tampil sekaligus saat dibuka, lengkap dengan banyak tombol uji coba.
3. **Bagian Akun tercampur hal teknis:** Keamanan PIN, Tutorial Install PWA (teks panjang), Watermark KTP (duplikat dengan Tools), Ulangi Panduan, dan Update Baru bertumpuk di satu tempat.

---

## 3. Rancangan Settings Baru (Ringkas & Bersih)

Halaman **Settings** tetap memakai **4 tab utama** di atas, tetapi isi di dalamnya dibuat **langsung tampil sebagai kartu datar yang ringkas** (tanpa perlu buka-tutup akordion berlapis, dan tanpa tombol `Buka Semua / Tutup Semua`).

### Tab 1: `Tampilan` (menggantikan `Kustomisasi UI`)
1. **Mode Aplikasi (Template Fokus)**
   - Cukup tampilkan nama template aktif + tombol **`Ganti Template`** (membuka modal pilihan template yang sudah rapi, tidak perlu daftar panjang 5 kartu di halaman Settings).
2. **Tema & Privasi** (1 kartu ringkas, 2 baris)
   - Toggle `Dark Mode / Light Mode`
   - Toggle `Samarkan Angka (Privacy Mode)`
3. **Menu Bawah HP (Bottom Nav)**
   - Komponen `BottomNavCustomizer` (pilih 2–5 tab, urutkan `↑` / `↓`, live preview).
4. **Modul Aktif & Tombol (+) Cepat**
   - Masuk ke 2 akordion ringan yang default-nya **tertutup** (`Atur Modul Aktif` dan `Atur Tombol Cepat (+)`) agar halaman tetap pendek bagi yang tidak perlu mengubahnya.

### Tab 2: `Notifikasi`
1. **Status Izin Perangkat** (1 baris atas): tombol `Aktifkan Notifikasi` jika belum aktif, atau badge `Aktif` + 1 tombol **`Kirim Tes Notifikasi`** (tidak perlu 4 tombol tes terpisah di tampilan utama; tes lanjutan bisa disembunyikan di link kecil `Tes lanjutan`).
2. **Daftar Pengingat Ringkas** (hanya toggle utama yang tampil; kolom jam/angka muncul **hanya ketika toggle-nya dinyalakan**):
   - `Pengingat Catat Keuangan Harian` -> kalau ON, baru muncul input jam.
   - `Tagihan Langganan` -> kalau ON, baru muncul input H-berapa hari.
   - `Saham & Watchlist` -> kalau ON, baru muncul persen & jam.
   - `Info Loker & Lamaran` -> toggle + opsi abaikan foto Telegram.
3. Satu tombol **`Simpan Pengaturan`** di bagian bawah.

### Tab 3: `Data`
1. **Ekspor & Backup**
   - Dua tombol sejajar: `Unduh Transaksi (CSV)` dan `Backup Penuh (JSON)`.
2. **Impor Mutasi CSV**
   - Langsung tampil di bawahnya (`CsvImportPanel`).
*(Tautan Ruang Bersama dihapus dari Settings karena sudah ada di menu For Relationship -> Berbagi.)*

### Tab 4: `Akun`
1. **Profil & Keamanan PIN**
   - Nama/email akun + status PIN (`Aktif / Belum diatur`) dengan tombol `Atur / Ubah PIN` yang membuka form ringkas atau modal (bukan form password panjang yang selalu terbuka).
2. **Bantuan & Aplikasi** (daftar tombol 1 baris per aksi, rapi):
   - `Pasang sebagai Aplikasi (PWA)` -> membuka panduan/modal install Android & iPhone (bukan teks panjang di halaman).
   - `Putar Ulang Panduan Fitur`
   - `Lihat Update Terbaru`
3. **Keluar dari Akun** (tombol merah di bawah).

---

## 4. Rencana Perubahan File (Saat Disetujui)

1. **`frontend/src/features/tools/ToolsPage.tsx`:**
   - Hapus kartu `For Relationship` dan `Ekspor, Impor CSV & Backup`.
   - Sisakan alat utilitas (**Watermark KTP (Lokal)**).
2. **`frontend/src/lib/appTemplates.ts` & `frontend/src/components/HeaderQuickMenu.tsx`:**
   - Pisahkan `For Relationship` dari grup `Tools & Alat Lokal` ke grup tersendiri (`Pribadi` / `Relationship`) dan perbarui label di Menu Cepat.
3. **`frontend/src/features/settings/SettingsPage.tsx`:**
   - Hapus tombol `Buka Semua / Tutup Semua` dan hilangkan akordion berlapis pada tab `Tampilan`, `Data`, dan `Akun`.
   - Terapkan progressive disclosure di tab `Notifikasi` (input jam/hari/persen hanya muncul saat toggle pengingatnya aktif).
   - Pindahkan panduan PWA dan form ubah PIN ke tampilan ringkas / modal agar tinggi halaman Settings jauh lebih pendek dan nyaman di HP.

---

## 5. Urutan Pengerjaan

1. **Tahap 1:** Pisahkan **For Relationship** dari **Tools** (`ToolsPage.tsx`, `appTemplates.ts`, `HeaderQuickMenu.tsx`).
2. **Tahap 2:** Sederhanakan **SettingsPage** tab `Tampilan`, `Data`, dan `Akun` (hapus akordion berlapis, jadikan panduan PWA & form PIN lebih ringkas).
3. **Tahap 3:** Sederhanakan tab `Notifikasi` (tampilkan input detail hanya saat toggle aktif + ringkas tombol tes).
4. **Tahap 4:** Uji tampilan mobile & desktop di lokal + verifikasi build (`tsc -b && vite build`).
