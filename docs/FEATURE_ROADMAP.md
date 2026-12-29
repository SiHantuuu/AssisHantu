# Rekomendasi Fitur Lanjutan - AssistHantu

- **Tanggal:** 2026-12-20
- **Dasar penyusunan:** fitur yang sudah ada saat ini (Money & Wealth, Stocks IDX, Calendar & Siklus, Workspace Notes/Ide/Karier, Template Fokus, Notifikasi Interaktif, PWA) serta celah yang terlihat saat pengembangan.
- **Terakhir diperbarui:** 2026-12-29
- **Status:** 16 dari 17 item utama sudah diimplementasikan. #15 (keamanan akun 2FA/Passkey) dipending sementara karena lingkup masih kecil. Lihat kolom **Status** di bawah.

Legenda:
- **Dampak:** Tinggi / Sedang / Rendah (seberapa terasa manfaatnya untuk pengguna)
- **Usaha:** S (1 hari), M (2-4 hari), L (1-2 minggu)

---

## Ringkasan Prioritas

| # | Fitur | Modul | Dampak | Usaha | Status |
|---|---|---|---|---|---|
| 1 | Transaksi berulang (recurring) otomatis | Money | Tinggi | M | [x] Selesai |
| 2 | Input cepat bahasa alami ("kopi 25rb gopay") | Money | Tinggi | M | [x] Selesai |
| 3 | Insight & ringkasan pengeluaran otomatis | Money | Tinggi | M | [x] Selesai |
| 4 | Ekspor & impor data (CSV/Excel, backup) | Semua | Tinggi | M | [x] Selesai (ekspor CSV, backup JSON & impor mutasi CSV) |
| 5 | Mode offline + antrean sinkron | PWA | Tinggi | L | [x] Selesai |
| 6 | Tren Net Worth historis | Money | Tinggi | S | [x] Selesai |
| 7 | Amplop budget / rollover sisa budget | Money | Sedang | M | [x] Selesai |
| 8 | Dividen & riwayat transaksi saham | Stocks | Sedang | M | [x] Selesai |
| 9 | Pencarian global (Ctrl+K) | Semua | Sedang | M | [x] Selesai |
| 10 | Widget & shortcut PWA | PWA | Sedang | S | [x] Selesai |
| 11 | Kalender: event berulang & tugas | Calendar | Sedang | M | [x] Tugas selesai (API + panel) |
| 12 | Siklus: log gejala harian & tren | Calendar | Sedang | S | [x] Log harian selesai (API + panel) |
| 13 | Notes: lampiran, tautan antar catatan, template | Workspace | Sedang | M | [x] Template & wikilink backlinks selesai (lampiran file menyusul) |
| 14 | Shared space (berbagi dompet/split dengan pasangan) | Money | Sedang | L | [x] Selesai (API + panel di Settings) |
| 15 | Login 2FA / Passkey | Keamanan | Sedang | M | [~] Dipending (lingkup masih kecil) |
| 16 | Code splitting & performa | Teknis | Sedang | S | [x] Selesai (`React.lazy` + `manualChunks`) |
| 17 | Tes otomatis di CI (pytest + Postgres) | Teknis | Sedang | M | [x] Selesai (job `backend-tests` di `ci-cd.yml`) |

---

## 1. Money & Wealth

### 1.1 Transaksi Berulang Otomatis (Recurring)
Saat ini hanya langganan yang punya siklus. Banyak pengeluaran/pemasukan rutin lain (gaji, kos, cicilan, uang jajan mingguan) masih dicatat manual.
- Tandai transaksi sebagai berulang: harian, mingguan, bulanan, tanggal tertentu.
- Mode: **catat otomatis** atau **minta konfirmasi** lewat notifikasi interaktif (`Catat` / `Lewati`).
- Gaji tanggal 25 otomatis masuk ke dompet terpilih.

### 1.2 Input Cepat Bahasa Alami
Ketik satu baris, sistem mengisi form:
- `kopi 25rb gopay` -> Pengeluaran Rp25.000, kategori Makan & Minum, dompet GoPay.
- `gaji 8jt bca kemarin` -> Pemasukan Rp8.000.000, dompet BCA, tanggal kemarin.
- Parser lokal (regex + kamus kategori) sebagai default, AI sebagai fallback bila `AI_VISION_API_KEY` diisi.
- Bisa dipakai juga dari PWA shortcut dan notifikasi harian.

### 1.3 Insight & Ringkasan Otomatis
Kartu insight di Home dan Laporan:
- "Pengeluaran makan minggu ini naik 32% dibanding rata-rata 4 minggu."
- "Budget Belanja tersisa Rp150.000 untuk 9 hari (Rp16.600/hari)."
- "3 langganan belum dipakai bulan ini? Total Rp187.000/bulan."
- Ringkasan mingguan via push setiap Minggu malam.

### 1.4 Tren Net Worth Historis
- Snapshot harian `net_worth`, saldo likuid, aset tetap, dan saham (job APScheduler 23:55 WIB).
- Grafik garis 3 bulan / 1 tahun / semua di Laporan.
- Usaha kecil karena data sudah dihitung di dashboard, tinggal disimpan per hari.

### 1.5 Budget Lanjutan
- **Rollover:** sisa budget bulan lalu dibawa ke bulan berikutnya (opsional per kategori).
- **Budget harian dinamis:** sisa budget dibagi sisa hari, ditampilkan di Home.
- **Template budget:** salin budget bulan lalu dengan satu tombol.

### 1.6 Kategori & Tag Lebih Fleksibel
- Sub-kategori (Makan > Kopi, Makan > Restoran).
- Tag bebas pada transaksi (`#liburan-bali`, `#kantor`) untuk laporan per proyek/acara.
- Aturan otomatis: merchant tertentu selalu masuk kategori tertentu.

### 1.7 Cicilan & Paylater
- Catat cicilan (kartu kredit, paylater, KPR/KKB) dengan tenor, bunga, sisa pokok.
- Masuk ke Kalender sebagai jatuh tempo dan ke notifikasi H-5 seperti langganan.
- Net Worth dikurangi total utang cicilan agar lebih akurat.

### 1.8 Multi-Mata Uang untuk Transaksi
- Transaksi dalam USD/SGD/JPY (misal saat traveling) dengan kurs otomatis ke IDR.
- Struk luar negeri dari Scan Struk otomatis terkonversi.

### 1.9 Shared Space dengan Pasangan/Keluarga
- Dompet bersama dan budget bersama dengan izin baca/tulis.
- Split bill bisa dikirim sebagai tautan ke teman untuk konfirmasi pembayaran.

---

## 2. Stocks & IDX

### 2.1 Riwayat Transaksi Saham
- Catat beli/jual per lot dengan tanggal dan fee broker, harga rata-rata dihitung otomatis.
- Realized P/L terpisah dari unrealized P/L.

### 2.2 Dividen & Corporate Action
- Catat dividen yang diterima (otomatis masuk sebagai pemasukan ke dompet RDN).
- Pengingat cum date / ex date untuk emiten di watchlist.

### 2.3 Alokasi Portofolio
- Diagram alokasi per sektor, per emiten, dan rasio saham vs aset lain.
- Peringatan konsentrasi (misal satu emiten > 30% portofolio).

### 2.4 Indikator Sederhana di Grafik
- Moving average 20/50/200, volume, dan garis target beli/jual langsung di grafik geser.

---

## 3. Calendar & Siklus

### 3.1 Event Berulang & Tugas (To-do)
- Event mingguan/bulanan/tahunan (ulang tahun otomatis tiap tahun).
- Tugas dengan tenggat dan checklist yang tampil di Agenda Home.

### 3.2 Integrasi Google Calendar
- Sinkron satu arah lewat ICS publik/privat Google (pakai validator anti-SSRF yang sudah ada).

### 3.3 Siklus: Log Harian & Tren
- Log harian satu ketukan: mood, gejala, energi, catatan.
- Grafik panjang siklus dan durasi haid dari waktu ke waktu.
- Prediksi makin akurat dengan rata-rata bergerak dan deteksi siklus tidak teratur.

---

## 4. Workspace

### 4.1 Notes Lebih Kaya
- Lampiran gambar/file (memakai upload privat per user yang sudah ada).
- Tautan antar catatan (`[[Judul Catatan]]`) dan daftar backlink.
- Template catatan: Notulen Rapat, Jurnal Harian, Rencana Belanja (dengan tabel + auto-sum).
- Kunci catatan tertentu dengan PIN.

### 4.2 Idea Vault
- Ubah ide menjadi tugas/event Kalender atau catatan dengan satu tombol.
- Voting/skor ide sederhana (dampak x usaha).

### 4.3 Career Tracker
- Pengingat follow-up otomatis 7/14 hari via push interaktif (`Sudah Follow Up` / `Tunda`).
- Statistik funnel lamaran (Applied -> Interview -> Offer) dan rata-rata waktu respons.
- Template email follow-up dan cover letter.

---

## 5. Pengalaman Aplikasi (UX & PWA)

### 5.1 Mode Offline + Antrean Sinkron
- Catat transaksi dan notes saat tanpa sinyal, tersimpan di IndexedDB.
- Otomatis dikirim ke server saat online kembali, dengan indikator "Menunggu sinkron".

### 5.2 Pencarian Global (Ctrl+K / tombol cari)
- Cari transaksi, catatan, ide, lowongan, event, dan emiten dari satu kotak pencarian.
- Juga sebagai command palette: "Catat transaksi", "Buka Budget", "Ganti template".

### 5.3 Shortcut & Widget PWA
- `shortcuts` di manifest: Catat Transaksi, Scan Struk, Tulis Note (tekan lama ikon aplikasi di Android).
- Share Target: bagikan foto struk dari galeri langsung ke Scan Struk.

### 5.4 Onboarding Interaktif
- Setelah memilih Template Fokus, tampilkan 3-4 langkah awal (buat dompet pertama, aktifkan notifikasi, coba scan struk).
- Data contoh (demo mode) untuk melihat tampilan sebelum mengisi data asli.

### 5.5 Personalisasi Tampilan
- Pilihan warna aksen dan ukuran teks.
- Urutan kartu Home bisa diatur (drag) sesuai template.

---

## 6. Data, Keamanan & Privasi

### 6.1 Ekspor, Impor & Backup
- Ekspor transaksi/laporan ke CSV dan Excel per periode.
- Impor mutasi dari CSV bank/e-wallet dengan pemetaan kolom.
- Backup terjadwal database (pg_dump harian ke folder terpisah + rotasi 7 hari) dan tombol "Unduh Semua Data Saya".

### 6.2 Keamanan Akun
- 2FA (TOTP) untuk login username/password, atau Passkey (WebAuthn).
- Daftar sesi/perangkat aktif dengan tombol "Keluar dari perangkat ini" (memanfaatkan `token_version`).
- Kunci otomatis aplikasi setelah X menit tidak aktif (memakai PIN yang sudah ada).

### 6.3 Log Aktivitas
- Riwayat perubahan penting (hapus transaksi, ubah saldo, ganti PIN) untuk audit pribadi.

---

## 7. Teknis & Kualitas

### 7.1 Performa Frontend
- Bundle saat ini sekitar 1,48 MB. Terapkan `React.lazy` per halaman (Stocks/lightweight-charts, Workspace, Settings) agar muat awal lebih cepat di HP.

### 7.2 Tes Otomatis di CI
- Jalankan `pytest` dengan service PostgreSQL di GitHub Actions sebelum deploy.
- Tes regresi multi-user (IDOR) dan tes keamanan yang sudah dibuat dijadikan permanen.

### 7.3 Deploy Lebih Aman
- Pindahkan konfigurasi khusus server (coldstart-proxy) ke `docker-compose.override.yml` agar `git pull` tidak pernah bentrok.
- Health check pasca deploy dan rollback otomatis ke image sebelumnya bila gagal.
- Monitoring ringan (uptime + notifikasi push ke admin saat backend down).

---

## Usulan Urutan Pengerjaan

1. **Tahap 1 (cepat terasa):** Tren Net Worth, Shortcut PWA, Code splitting, Override compose untuk deploy.
2. **Tahap 2 (inti keuangan):** Transaksi berulang, Input bahasa alami, Insight otomatis, Ekspor/Impor CSV.
3. **Tahap 3 (kenyamanan):** Pencarian global, Budget rollover, Cicilan & paylater, Event berulang.
4. **Tahap 4 (lanjutan):** Mode offline, Riwayat & dividen saham, 2FA/Passkey, Shared space.
