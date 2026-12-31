# Perencanaan Discoverability Fitur Money (Mode All-in-One) - AssistHantu

- **Tanggal:** 2027-01-01
- **Status:** Selesai diimplementasikan (siap diuji di lokal)
- **Masalah:** Di mode **All-in-One**, modul **Money** menampung **8 fitur besar** (`Overview & Dompet`, `Riwayat Transaksi`, `Budget Bulanan`, `Split & Utang`, `Langganan`, `Goals & Planner`, `Investasi Tetap`, `Laporan & Grafik`). Saat ini di HP, 7 fitur lainnya tersembunyi di balik dropdown atau tab geser, sehingga banyak pengguna tidak sadar fitur-fitur tersebut ada.
- **Tujuan:** Membuat seluruh fitur di dalam **Money** langsung terlihat dan mudah ditemukan dalam 1 ketukan, **tanpa** membuat tampilan terasa penuh atau membingungkan.

---

## Mengapa Pola Sekarang Kurang Ter-notice?

1. **Dropdown tersembunyi:** Pengguna yang baru membuka tab `Money` hanya melihat `Overview & Dompet` dan tidak terpikir untuk menekan tombol dropdown menu di atas.
2. **Tab geser horizontal (scroll samping):** Di layar HP, tab ke-4 sampai ke-8 (`Split & Utang`, `Langganan`, `Goals`, `Investasi Tetap`, `Laporan`) terpotong di luar layar.
3. **Tidak ada ringkasan status per fitur:** Pengguna tidak melihat angka kecil (seperti jumlah langganan aktif, progres goal, atau sisa budget) yang memancing mereka membuka fitur tersebut.

---

## Solusi yang Direkomendasikan (4 Lapisan Ringkas)

### 1. Grid "Menu Keuangan" 2x4 di Halaman Overview Money (Paling Efektif)
Tepat di bawah kartu **Total Saldo** pada tab `Overview & Dompet` (khususnya saat di mobile), tampilkan **grid ikon ringkas 4 kolom x 2 baris** (mirip gaya menu cepat GoPay / Jago / Livin'):

```
[ Riwayat ]   [ Budget ]    [ Goals ]     [ Laporan ]
[ Langganan ] [ Split/Utang ] [ Obligasi ] [ Scan Struk ]
```

- **Kenapa ini berhasil:**
  - Tidak perlu scroll samping, tidak perlu klik dropdown, **semua 8 fitur langsung terlihat dalam 1 layar**.
  - Memakai ikon bersih + label 1-2 kata sehingga tetap lapang dan tidak terasa ramai.
  - Dilengkapi **badge angka mini opsional** jika ada data aktif (misal `3` di Langganan, atau titik indikator jika ada tagihan H-5).
  - Saat salah satu ikon diketuk, langsung membuka tab tersebut dengan tombol `← Kembali ke Money` yang jelas di bagian atas.

### 2. Kartu "Ringkasan Pintar" yang Bisa Diketuk (Actionable Preview Cards)
Di bawah grid ikon pada `Overview & Dompet`, tampilkan **2-3 kartu mini** yang langsung memperlihatkan status fitur tersembunyi — dan kalau diketuk langsung masuk ke tab-nya:
- **Budget Bulan Ini:** *"Terpakai 62% · Sisa Rp1,2 jt"* -> ketuk untuk buka `Budget Bulanan`.
- **Langganan & Tagihan:** *"2 tagihan jatuh tempo minggu ini"* -> ketuk untuk buka `Langganan`.
- **Goals & Obligasi:** *"Total aset tetap Rp15 jt · 2 target aktif"* -> ketuk untuk buka `Goals` / `Investasi Tetap`.

*(Kartu yang fiturnya dimatikan di Settings otomatis disembunyikan.)*

### 3. Strip Tab Atas Disederhanakan (4 Tab Inti + "Lainnya")
Untuk navigasi cepat antar-tab saat sudah berada di dalam `Money`:
- Di **Desktop:** tampilkan tab dengan indikator yang jelas + badge jumlah item.
- Di **Mobile:** saat berada di sub-halaman (misal `Langganan`), tampilkan header ringkas **`← Money / Langganan`** + tombol **`Pindah Menu`** agar pengguna tidak tersesat dan tahu mereka sedang di dalam modul Money.

### 4. Banner Kecil "Coba Mode Fokus Keuangan" (Sekali Saja, Bisa Ditutup)
Jika pengguna sering membuka banyak sub-fitur di Money dalam mode `All-in-One`, tampilkan tip kecil yang bisa ditutup (`×`):
> *"Sering pakai fitur keuangan? Kamu bisa ganti ke Template **Fokus Keuangan** agar Dompet, Transaksi, Budget, Rencana, dan Laporan langsung muncul di menu bawah."*

---

## Perbandingan Sebelum vs Sesudah

| Aspek | Sebelumnya | Sesudah Rencana Ini |
|---|---|---|
| Menemukan `Langganan` / `Goals` / `Obligasi` | Harus klik dropdown atau geser tab | **Langsung terlihat** di grid ikon 4x2 halaman Money |
| Mengetahui ada fitur `Split & Utang` | Sering terlewat | Terlihat di grid + bisa langsung ketuk |
| Keramaian layar | Banyak pill tab berjejer memanjang | Grid ikon simetris, rapi, lapang |
| Pindah balik dari sub-tab di HP | Harus buka dropdown lagi | Cukup ketuk `← Money` di kiri atas |

---

## Rencana Teknis & File yang Akan Diubah (Saat Disetujui)

1. **`frontend/src/features/money/components/MoneyFeatureGrid.tsx` (baru):**
   - Komponen grid ikon 4 kolom (mobile) / 4-8 kolom (desktop) yang otomatis memfilter berdasarkan `featureFlags` (`money_split_debts`, `money_subscriptions`, `money_goals`, `money_investments`).
   - Mendukung badge angka opsional (jumlah langganan aktif, target goals, utang belum lunas).
2. **`frontend/src/features/money/components/MoneyOverviewTab.tsx`:**
   - Memasang `<MoneyFeatureGrid />` tepat di bawah ringkasan saldo/dompet.
   - Menambahkan 2-3 kartu ringkasan cepat (Budget, Langganan, Goals/Investasi) yang bisa diketuk langsung menuju tab terkait.
3. **`frontend/src/features/money/MoneyPage.tsx`:**
   - Memperjelas navigasi balik `← Money` saat membuka sub-tab di mobile agar perpindahan terasa alami seperti aplikasi perbankan modern.
   - Menambahkan tip ringkas yang bisa ditutup (*dismissible*) untuk mengenalkan Template Fokus Keuangan.

---

## Urutan Pengerjaan

1. **Tahap 1:** Buat `MoneyFeatureGrid.tsx` (grid ikon 4x2 + filter `featureFlags`) dan pasang di `MoneyOverviewTab.tsx`.
2. **Tahap 2:** Tambahkan kartu ringkasan cepat yang bisa diketuk (Budget, Langganan, Goals/Investasi) di `MoneyOverviewTab.tsx`.
3. **Tahap 3:** Rapikan header balik `← Money` pada sub-tab mobile di `MoneyPage.tsx` + tip dismissible Template Fokus Keuangan.
4. **Tahap 4:** Uji tampilan mobile & desktop di lokal + verifikasi build (`tsc -b && vite build`).
