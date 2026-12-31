# Perencanaan Penyederhanaan UI/UX - AssistHantu

- **Tanggal:** 2026-12-31
- **Status:** Selesai diimplementasikan (siap diuji di lokal)
- **Tujuan:** Membuat tampilan AssistHantu jauh lebih tenang, tidak ramai, mudah dipahami pengguna baru, dan bisa disesuaikan dengan kebiasaan masing-masing pengguna (baik di HP/PWA maupun desktop).

---

## Ringkasan Masalah Saat Ini

1. **Header mobile terlalu padat:** Di sebelah logo `AssistHantu` ada 5 ikon sekaligus (`Search`, `Tools`, `Samarkan Angka / Mata`, `Dark Mode`, `Settings`). Pengguna baru langsung disuguhi terlalu banyak tombol sebelum memahami aplikasi.
2. **Pengguna baru bingung fungsi tiap menu:** Banyak modul (Money, Stocks, Calendar, Workspace, Tools, For Relationship) tetapi belum ada panduan interaktif langsung di layar (*spotlight tour*) yang menjelaskan fungsi singkat tiap bagian.
3. **Navigasi bawah (Bottom Nav) kaku:** Menu bawah (`Home`, `Money`, `Stocks`, `Calendar`, `Workspace`) hanya mengikuti template bawaan, belum bisa dipilih atau diurutkan sendiri oleh pengguna (misalnya ingin menaruh `Tools` atau `Love` langsung di bawah dan menyembunyikan `Stocks`).

---

## Pilar 1: Penyederhanaan Header Atas (Mobile & Desktop)

### Rekomendasi Desain Header Mobile
Dari **5 ikon** diringkas menjadi maksimal **2 tombol saja** di sisi kanan header:

```
[ Logo AssistHantu ]                          [ Cari ]  [ Menu / Profil ]
```

1. **Tombol 1: `Search` (Ikon Kaca Pembesar)**
   - Tetap di header karena aksi paling cepat untuk lompat ke fitur/data apa pun.
2. **Tombol 2: `Quick Menu` (Ikon Avatar/Titik Tiga/Grid Kecil)**
   - Saat diketuk, membuka **Popover / Bottom Sheet ringkas** yang berisi:
     - **Samarkan Angka (Privacy Mode)** -> toggle langsung dengan status `Aktif / Mati`
     - **Tampilan (Dark / Light Mode)** -> toggle langsung
     - **Tools & For Relationship** -> pintasan ke `/tools` dan `/relationship`
     - **Ulangi Panduan (Tour)** -> memutar ulang tutorial highlight
     - **Pengaturan (Settings)** -> masuk ke `/settings`

> **Alternatif lebih minimalis (jika ingin Privacy Mode tetap 1 ketukan):**
> Header berisi **3 tombol**: `Search`, `Mata (Privacy Blur)`, dan `Menu (...)` — sementara `Dark Mode`, `Tools`, dan `Settings` masuk ke dalam `Menu (...)`. Rekomendasi utama tetap **2 tombol** agar header benar-benar lega.

### Penyederhanaan Sidebar Desktop
- Di sidebar kiri, pindahkan `Samarkan Angka` dan `Dark Mode` ke satu baris ikon ringkas di bagian bawah (footer sidebar) atau ke menu profil agar area navigasi utama lebih bersih dan tidak bersaing secara visual.

---

## Pilar 2: Tutorial Interaktif Awal (Spotlight / Coach-Mark Tour)

Alih-alih teks panjang, pengguna baru dipandu langsung dengan **highlight terang di elemen asli** (area lain digelapkan lembut) + kartu penjelasan singkat 1-2 kalimat di samping/bawah elemen.

### Alur Langkah Tour (5-6 langkah singkat, < 30 detik)

| Langkah | Target Elemen (`data-tour="..."`) | Judul | Penjelasan Singkat |
|---|---|---|---|
| 1 | `tour-nav-home` | Ringkasan Harian | Lihat total kekayaan bersih, arus kas bulan ini, dan agenda terdekat dalam satu layar. |
| 2 | `tour-nav-money` | Keuangan & Wealth | Catat transaksi cepat, scan struk, atur budget bulanan, dan pantau target tabungan. |
| 3 | `tour-nav-main` (Stocks/Calendar/Workspace) | Modul Produktivitas | Pantau saham IDX, kalender + siklus, catatan pintar, dan lamaran kerja sesuai kebutuhanmu. |
| 4 | `tour-fab` | Tombol Aksi Cepat (+) | Catat pengeluaran, scan struk, atau tulis catatan dari halaman mana saja dengan satu ketukan. |
| 5 | `tour-header-search` | Pencarian Global | Cari transaksi, catatan, saham, atau lompat ke fitur apa pun secara instan. |
| 6 | `tour-header-menu` | Menu Cepat & Kustomisasi | Aktifkan mode privasi, ubah tema, buka Tools/Love, atau atur ulang menu bawah sesuai keinginanmu. |

### Aturan UX Tour
- **Tidak memaksa:** Selalu ada tombol **`Lewati`** di pojok, indikator langkah (`2 / 6`), tombol **`Kembali`** dan **`Lanjut / Selesai`**.
- **Pintar terhadap fitur aktif:** Jika pengguna mematikan `Stocks` atau `FAB`, langkah tour untuk elemen yang tidak tampil otomatis dilewati (tidak pernah menyorot area kosong).
- **Kapan muncul:**
  - Otomatis **sekali** setelah pengguna selesai memilih Template Fokus (atau saat pertama kali masuk dashboard jika belum pernah melihat tour).
  - Status disimpan di `uiStore` (`tourCompleted: boolean`) + `localStorage` agar tidak muncul lagi.
  - Bisa diputar ulang kapan saja dari **Quick Menu** atau **Settings -> Panduan Aplikasi**.
- **Ringan tanpa library berat:** Dibangun sendiri memakai `getBoundingClientRect()` + SVG/CSS mask overlay + `ResizeObserver` / `scrollIntoView` agar bundle tetap kecil (< 5 kB) dan stabil di PWA iOS/Android.

---

## Pilar 3: Kustomisasi Navigasi Bawah (Custom Bottom Nav)

Pengguna bisa menentukan sendiri tab apa saja yang tampil di navigasi bawah HP/PWA (dan urutannya), tanpa terikat penuh pada template bawaan.

### Opsi Tab yang Bisa Dipilih
Semua modul yang tersedia dapat dipilih menjadi slot Bottom Nav:
- **Home** (`/`)
- **Money** (`/money`)
- **Stocks** (`/stocks`)
- **Calendar** (`/calendar`)
- **Workspace** (`/workspace`)
- **Tools** (`/tools`)
- **For Relationship / Love** (`/relationship`)
- **Settings** (`/settings`) — opsional jika pengguna ingin Settings langsung di bawah

*(Jika menggunakan template `Fokus Keuangan`, slot khusus seperti `Dompet`, `Transaksi`, `Budget`, `Rencana`, `Laporan` juga tersedia sebagai preset bawaan.)*

### Batasan & Guardrail UX
- **Minimal 2 tab, maksimal 5 tab** di Bottom Nav (di atas 5 tab membuat label terpotong dan area sentuh sempit di layar HP kecil).
- **Bisa diatur urutannya** dengan tombol panah atas/bawah (`↑` / `↓`) yang nyaman ditekan di HP (tidak wajib drag-and-drop yang sering bentrok dengan scroll layar sentuh).
- **Pratinjau langsung (Live Preview):** Saat pengguna mencentang/menggeser urutan di Settings, kotak pratinjau Bottom Nav langsung berubah di tempat sehingga pengguna bisa melihat hasilnya sebelum kembali ke Beranda.
- **Tombol `Reset ke Bawaan Template`:** Satu klik untuk mengembalikan urutan default template jika pengguna ingin mulai ulang.

---

## Pilar 4: Tab Khusus "Tampilan & Kustomisasi" di Settings

Agar pengaturan tampilan tidak tenggelam di antara pengaturan akun, notifikasi, dan ekspor data, halaman `SettingsPage` dibagi menjadi **tab yang rapi di bagian atas**:

| Tab di Settings | Isi Pengaturan |
|---|---|
| **Kustomisasi UI** *(baru, fokus utama)* | 1. **Template Fokus** (pilih preset)<br>2. **Atur Menu Bawah (Bottom Nav)** (pilih 2-5 tab + urutkan + live preview)<br>3. **Modul Aktif / Nonaktif** (toggle per fitur)<br>4. **Tombol Aksi Cepat (FAB)** & **Tema / Privasi** |
| **Notifikasi** | Pengaturan Web Push harian, langganan H-5, saham, loker |
| **Data & Backup** | Ekspor CSV/JSON, Impor Mutasi CSV, tautan Ruang Bersama |
| **Akun & Aplikasi** | Profil, PIN Kunci, Pasang PWA, Ulangi Tutorial (Tour), Lihat Update Baru, Keluar |

Dengan pemisahan tab ini, pengguna yang ingin mengatur UI sesuai keinginannya langsung masuk ke tab **Kustomisasi UI** tanpa perlu menggulir panjang.

---

## Rencana Teknis & File yang Akan Diubah

### 1. State Management (`frontend/src/stores/uiStore.ts`)
Tambahkan state baru yang dipersist ke `localStorage` (dan disinkronkan ke `/api/v1/settings` bila diperlukan):
- `customMobileNav: CustomNavItemId[] | null` (`null` = pakai bawaan template)
- `tourCompleted: boolean`
- `tourActive: boolean`

### 2. Komponen Baru
- `frontend/src/components/HeaderQuickMenu.tsx` — Popover/sheet ringkas untuk `Samarkan Angka`, `Dark/Light Mode`, `Tools`, `For Relationship`, `Ulangi Tutorial`, dan `Settings`.
- `frontend/src/components/OnboardingTour.tsx` — Overlay spotlight interaktif berbasis `data-tour` dengan navigasi langkah dan skip.
- `frontend/src/features/settings/BottomNavCustomizer.tsx` — Pengatur pilihan tab (2-5 item), tombol naik/turun urutan, live preview bar, dan tombol reset.

### 3. File yang Diperbarui
- `frontend/src/components/Layout.tsx`:
  - Ringkas header mobile dari 5 ikon menjadi 2 tombol (`Search` + `HeaderQuickMenu`).
  - Render `BottomNav` berdasarkan `customMobileNav` (jika diset) atau fallback ke template.
  - Pasang atribut `data-tour="..."` pada elemen target dan mount `<OnboardingTour />`.
- `frontend/src/features/settings/SettingsPage.tsx`:
  - Tambahkan tab navigasi (`Kustomisasi UI`, `Notifikasi`, `Data & Backup`, `Akun & Aplikasi`).
  - Pasang `<BottomNavCustomizer />` dan tombol **Mulai Ulang Tutorial** di dalam tab yang sesuai.
- `frontend/src/lib/changelog.ts`:
  - Naikkan versi agar pengguna PWA mendapat pemberitahuan singkat tentang penyederhanaan header, kustomisasi menu bawah, dan tutorial interaktif.

---

## Urutan Pengerjaan (Bertahap)

1. **Tahap 1 (Dampak visual langsung):** Ringkas header mobile (5 ikon -> 2 tombol + `HeaderQuickMenu`).
2. **Tahap 2 (Kontrol penuh pengguna):** Tambah `customMobileNav` di `uiStore`, bangun `BottomNavCustomizer`, dan rapikan `SettingsPage` menjadi 4 tab (`Kustomisasi UI`, `Notifikasi`, `Data & Backup`, `Akun & Aplikasi`).
3. **Tahap 3 (Ramah pengguna baru):** Bangun `OnboardingTour` (spotlight highlight) + tombol putar ulang tutorial.
4. **Tahap 4 (Verifikasi):** Uji tampilan mobile & desktop di lokal (`127.0.0.1:5173`), cek build `tsc -b && vite build`, dan pastikan tidak ada overflow atau kontras tombol yang kurang.
