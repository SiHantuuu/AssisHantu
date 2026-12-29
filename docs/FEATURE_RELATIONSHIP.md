# For Relationship - Rancangan Fitur Pasangan

- **Tanggal:** 2026-12-29 (revisi 3)
- **Status:** usulan (belum dikerjakan)
- **Tujuan:** ruang pribadi untuk mengelola hubungan, dari masa pacaran, persiapan menikah, sampai kehamilan.
- **Prinsip utama:** fitur ini **dipakai sendiri**. Tidak ada status hubungan dan tidak wajib mengundang pasangan. Semua data **pribadi secara default**, lalu **pemilik memilih sendiri** bagian mana yang mau dibagikan, ke siapa, dan dengan izin apa.
- **Dasar teknis:** Goals & Planner, Budget Bulanan, Transaksi, Calendar & Calendar Tasks, Siklus, Notes dengan tabel + auto-sum, Notifikasi Push, dan Shared Space (untuk bagian yang dipilih untuk dibagikan).

Legenda:
- **Dampak:** Tinggi / Sedang / Rendah
- **Usaha:** S (1 hari), M (2-4 hari), L (1-2 minggu)

---

## Ringkasan

| # | Fitur | Bagian | Bisa dibagikan? | Dampak | Usaha |
|---|---|---|---|---|---|
| 1 | Catatan Do & Don't | Pacaran | Ya, per item | Tinggi | S |
| 2 | Hal Penting tentang Dia | Pacaran | Ya, per item | Tinggi | S |
| 3 | Tanggal Spesial & Anniversary | Pacaran | Ya, per tanggal | Tinggi | S |
| 4 | Ide Kencan & Wishlist Hadiah | Pacaran | Ya (wishlist sebaiknya tetap rahasia) | Sedang | S |
| 5 | Catatan Kesepakatan & Refleksi | Pacaran | Kesepakatan ya, refleksi pribadi | Sedang | S |
| 6 | Budget Nikah (pos, vendor, pembayaran) | Menikah | Ya, seluruh bagian | Tinggi | L |
| 7 | Checklist & Linimasa Nikah | Menikah | Ya, seluruh bagian | Tinggi | M |
| 8 | Daftar Tamu & RSVP | Menikah | Ya, seluruh bagian | Sedang | M |
| 9 | Program Hamil | Hamil | Ya, dengan konfirmasi | Tinggi | M |
| 10 | Tracker Kehamilan per Minggu | Hamil | Ya, dengan konfirmasi | Tinggi | M |
| 11 | Budget Persalinan & Perlengkapan Bayi | Hamil | Ya, seluruh bagian | Tinggi | M |
| 12 | Jadwal Kontrol & Imunisasi | Hamil | Ya, seluruh bagian | Sedang | S |
| 13 | Halaman For Relationship + Template Fokus | Semua | - | Sedang | S |
| 14 | Pengaturan Berbagi (pilih bagian & izin) | Semua | - | Tinggi | M |

---

## 1. Cara Kerja Umum

- Menu baru **For Relationship** berisi tiga bagian: **Pacaran**, **Menikah**, **Hamil**.
- Tidak ada pilihan status hubungan. Setiap bagian bisa diaktifkan atau disembunyikan sendiri di Settings (memakai sistem fitur aktif/nonaktif yang sudah ada).
- Semua data milik akun sendiri, seperti Notes dan Money saat ini.
- Tidak ada yang terbagi otomatis. Pemilik memilih sendiri apa yang dibagikan lewat **Pengaturan Berbagi** (lihat bagian 1.1).

### 1.1 Pengaturan Berbagi (pemilik yang memilih)

**Langkah:**
1. Buka **For Relationship > Berbagi**, tekan **Undang Pasangan** (email atau tautan sekali pakai, berlaku 48 jam).
2. Centang bagian yang mau dibagikan, lalu pilih izinnya.
3. Pasangan menerima undangan dan hanya melihat bagian yang dicentang.

**Pilihan per bagian:**

| Bagian | Bagikan | Izin |
|---|---|---|
| Do & Don't | [ ] | Lihat / Edit |
| Hal Penting tentang Dia | [ ] | Lihat / Edit |
| Tanggal Spesial | [ ] | Lihat / Edit |
| Ide Kencan | [ ] | Lihat / Edit |
| Kesepakatan | [ ] | Lihat / Edit |
| Budget Nikah | [x] | Edit |
| Checklist Nikah | [x] | Edit |
| Daftar Tamu | [ ] | Lihat / Edit |
| Program Hamil & Tracker Kehamilan | [ ] | Lihat saja |
| Budget Bayi | [ ] | Lihat / Edit |
| Jadwal Kontrol & Imunisasi | [ ] | Lihat / Edit |

**Aturan:**
- Default semua **tidak dicentang**. Contoh di atas hanya ilustrasi.
- **Per item:** di bagian yang tidak dibagikan, satu item tetap bisa dibagikan lewat ikon gembok (misal satu kesepakatan saja). Sebaliknya, di bagian yang dibagikan, item bisa dikunci menjadi pribadi.
- **Selalu pribadi, tidak bisa dibagikan:** Refleksi pribadi, Wishlist Hadiah (supaya kejutan tetap aman), dompet, transaksi, dan modul lain di luar For Relationship.
- **Data kesehatan** (Program Hamil, Tracker Kehamilan) butuh konfirmasi tambahan sebelum dibagikan dan izinnya hanya **Lihat**.
- Pemilik bisa mengubah centang atau mencabut akses kapan saja, berlaku langsung.
- Pasangan yang diundang bisa ikut menambah data di bagian yang diberi izin Edit. Data tambahan itu tetap milik ruang bersama, bukan dompet atau akunnya.
- Halaman **Berbagi** menampilkan ringkasan: "Kamu membagikan 3 bagian ke Rina" agar selalu jelas apa yang terlihat.

---

## 2. Pacaran

### 2.1 Catatan Do & Don't
Daftar dua kolom yang mudah dibaca di HP.

| Do (Dia suka) | Don't (Dia tidak suka) |
|---|---|
| Dikabari kalau pulang telat | Dibandingkan dengan orang lain |
| Dibelikan martabak manis | Telepon saat jam kerja |
| Diajak jalan sore | Kejutan di depan banyak orang |

- Tambah item satu ketukan, hapus dengan konfirmasi.
- Kategori opsional: Makanan, Komunikasi, Kebiasaan, Pemicu Emosi.
- Tanda bintang untuk item paling penting, tampil di atas.

### 2.2 Hal Penting tentang Dia
Kartu ringkas untuk hal yang sering lupa, format `label: isi`:
- Makanan/minuman favorit, ukuran baju & sepatu, alergi, golongan darah.
- Nama orang tua, saudara, sahabat dekat, dan ulang tahun mereka.
- Bahasa cinta (love language), hobi, cita-cita, hal yang ditakuti.
- Kontak darurat.
- Bisa tambah label sendiri.

### 2.3 Tanggal Spesial
- Tanggal jadian, ulang tahun dia dan keluarganya, hari pertama ketemu.
- Otomatis masuk **Calendar** sebagai event berulang tahunan.
- Pengingat push H-7 (cari hadiah) dan H-1 (siapkan rencana).
- Hitungan: "Sudah 1 tahun 3 bulan 12 hari bersama" (dari tanggal jadian yang diisi sendiri).

### 2.4 Ide Kencan & Wishlist Hadiah
- Daftar ide kencan dengan estimasi biaya, tandai `Sudah`, beri foto dan rating.
- Wishlist hadiah dengan tautan dan harga, bisa dijadikan **Goal** tabungan satu tombol.
- Tombol "Acak Ide Kencan".
- Pengeluaran kencan bisa dicatat langsung sebagai transaksi dengan kategori `Kencan`.

### 2.5 Catatan Kesepakatan & Refleksi
- Kesepakatan yang pernah dibuat berdua (misal "Kabari kalau di luar lewat jam 22.00").
- Catatan refleksi setelah konflik dengan format tetap: **Masalah**, **Perasaanku**, **Yang aku pelajari**, **Kesepakatan**, **Tanggal cek ulang**.
- Pengingat cek ulang lewat notifikasi.

---

## 3. Menikah

### 3.1 Budget Nikah

- Pribadi secara default. Bisa dibagikan ke pasangan lewat **Pengaturan Berbagi** (bagian 1.1) dengan izin Lihat atau Edit.
- Dompet dan transaksi pribadi tetap tidak terlihat pasangan walaupun Budget Nikah dibagikan.

**Tabel budget dengan total otomatis:**

| Pos | Estimasi | Realisasi | Sudah Dibayar | Penanggung | Status |
|---|---|---|---|---|---|
| Gedung | Rp40.000.000 | Rp38.500.000 | Rp20.000.000 (DP) | Berdua | DP |
| Katering 500 pax | Rp45.000.000 | - | - | Keluarga Wanita | Survei |
| Dekorasi | Rp15.000.000 | - | - | Saya | Belum |
| **Total** | **Rp100.000.000** | **Rp38.500.000** | **Rp20.000.000** | | |

- Template pos bawaan: lamaran, seserahan, mahar, akad/pemberkatan, resepsi, gedung, katering, dekorasi, MUA & busana, dokumentasi, undangan, souvenir, cincin, KUA/catatan sipil, bulan madu. Bisa tambah pos sendiri.
- Kolom **Penanggung** (Saya / Pasangan / Berdua / Keluarga) untuk tahu siapa menanggung apa.
- Ringkasan: total estimasi, total realisasi, sisa yang belum dibayar, persentase terpakai.
- Peringatan bila realisasi melewati estimasi.

**Vendor:**
- Nama, kontak, harga penawaran, tanggal survei, catatan, rating, status (`Survei` / `Booking` / `Lunas`).
- Bandingkan 2-3 vendor per pos dalam satu tabel.

**Pembayaran:**
- Jadwal DP dan pelunasan per vendor, muncul di Calendar dan diingatkan H-5 (seperti langganan).
- Saat ditandai dibayar, bisa langsung dicatat sebagai **transaksi pengeluaran** di dompet pribadi pemilik akun (tidak terlihat pasangan).

**Dana Nikah:**
- Terhubung ke **Goal** "Dana Nikah" pribadi dengan target per minggu/bulan, sama seperti Goal Planner yang ada.

### 3.2 Checklist & Linimasa Nikah
- 12 bulan sebelum: tentukan tanggal, budget, gedung.
- 6 bulan: vendor utama, busana, undangan.
- 3 bulan: dokumen KUA/catatan sipil, sebar undangan.
- 1 bulan: fitting terakhir, konfirmasi vendor, susunan acara.
- 1 minggu: pembayaran akhir, gladi resik.
- Setiap item punya tenggat dan masuk Calendar Tasks.

### 3.3 Daftar Tamu & RSVP
- Ketik manual atau impor dari CSV, kelompokkan (Keluarga, Teman Kantor, dst).
- Status: `Diundang`, `Hadir`, `Tidak Hadir`, `Belum Jawab`, jumlah orang per undangan.
- Total tamu bisa dipakai untuk menghitung estimasi katering di Budget Nikah (pax x harga per porsi).
- Catatan amplop/hadiah setelah acara.

---

## 4. Hamil

### 4.1 Program Hamil
- Memakai data **Siklus** yang sudah ada untuk menandai perkiraan masa subur dan ovulasi di Calendar.
- Pengingat harian vitamin (misal asam folat).
- Pengingat kontrol ke dokter.
- Disclaimer: hanya perkiraan, bukan pengganti konsultasi medis.

### 4.2 Tracker Kehamilan
- Isi HPHT (hari pertama haid terakhir), aplikasi menghitung usia kehamilan dan HPL.
- Kartu mingguan: perkiraan ukuran janin, perubahan yang umum terjadi, hal yang perlu disiapkan.
- Log harian: berat badan, keluhan, gerakan janin, mood (memperluas Log Harian Siklus).
- Catatan hasil USG dengan foto (upload privat).

### 4.3 Budget Persalinan & Perlengkapan Bayi
- Template pos: kontrol & USG, vitamin, persalinan (normal/caesar), rumah sakit, perlengkapan bayi, aqiqah/syukuran, dana darurat.
- Checklist perlengkapan bayi dengan harga dan status beli, total otomatis.
- Catatan pertanggungan BPJS/asuransi.
- Terhubung ke Goal "Dana Persalinan".

### 4.4 Jadwal Kontrol & Imunisasi
- Jadwal kontrol kehamilan per trimester di Calendar.
- Setelah lahir: jadwal imunisasi dasar bayi dengan pengingat push.
- Catatan tumbuh kembang (berat, panjang, lingkar kepala).

---

## 5. Integrasi dengan Fitur yang Sudah Ada

| Fitur lama | Peran di For Relationship |
|---|---|
| Calendar & Calendar Tasks | Tanggal spesial, jatuh tempo vendor, checklist nikah, kontrol hamil |
| Siklus & Log Harian | Masa subur (promil), log kehamilan |
| Goals & Planner | Dana nikah, dana persalinan, hadiah |
| Budget & Transaksi | Pengeluaran kencan, pembayaran vendor, perlengkapan bayi |
| Notes (tabel + auto-sum) | Dasar tampilan tabel budget dan daftar |
| Notifikasi Push | H-7 anniversary, H-5 jatuh tempo vendor, vitamin, imunisasi |
| Shared Space | Wadah bagian yang dipilih untuk dibagikan |
| Pencarian Global | Cari catatan, vendor, tamu |

---

## 6. Navigasi & Template Fokus

- Tambah feature flag `relationship` di Settings, dengan sub-pilihan **Pacaran**, **Menikah**, **Hamil** yang bisa dinyalakan masing-masing.
- Tambah template **Relationship** ke `appTemplates.ts` untuk yang ingin fokus ke fitur ini.
- Halaman **For Relationship** memakai tab: `Pacaran` | `Menikah` | `Hamil` (tab yang dimatikan tidak tampil).
- Kartu ringkas di Home (opsional):
  - Event spesial terdekat dan hitungan hari bersama.
  - 3 item Do & Don't berbintang.
  - Progres Budget Nikah (terpakai vs estimasi) atau minggu kehamilan, sesuai bagian yang aktif.

---

## 7. Rancangan Teknis Singkat

### Tabel baru (migrasi `0014_relationship`)
Semua tabel konten punya `owner_id` dan kolom `is_private` (kunci per item):
- `relationship_notes` (id, owner_id, kind: `do` / `dont` / `love_map` / `agreement` / `reflection` / `wishlist`, label, content, is_starred, category, is_private)
- `relationship_dates` (id, owner_id, title, date, recurrence, remind_days_before, is_private)
- `date_ideas` (id, owner_id, title, est_cost, done_at, rating, is_private)
- `wedding_plans` (id, owner_id, title, wedding_date, total_estimate)
- `wedding_budget_items` (id, plan_id, category, estimate, actual, paid, payer, vendor_id, due_date, status, is_private)
- `wedding_vendors` (id, plan_id, name, contact, quote, rating, status, is_private)
- `wedding_tasks` (id, owner_id, title, due_date, done_at, is_private)
- `wedding_guests` (id, owner_id, name, group, invited_count, rsvp_status, gift_note, is_private)
- `pregnancy_trackers` (id, owner_id, lmp_date, due_date)
- `pregnancy_logs` (id, tracker_id, log_date, weight, symptoms, kicks, mood, note)

Pengaturan berbagi:
- `relationship_shares` (id, owner_id, partner_user_id, invite_token_hash, invite_expires_at, status: `pending` / `active` / `revoked`)
- `relationship_share_sections` (id, share_id, section: `do_dont` / `love_map` / `dates` / `date_ideas` / `agreements` / `wedding_budget` / `wedding_tasks` / `wedding_guests` / `pregnancy` / `baby_budget` / `checkups`, permission: `view` / `edit`, health_confirmed_at)

Semua migrasi memakai `IF NOT EXISTS` seperti migrasi sebelumnya.

### Endpoint (prefix `/api/v1/relationship`)
- `GET/POST/PATCH/DELETE /notes`, `/dates`, `/date-ideas`, `POST /date-ideas/random`
- `GET/POST/PATCH/DELETE /wedding/plan`, `/wedding/budget`, `/wedding/vendors`
- `POST /wedding/plan/invite`, `DELETE /wedding/plan/members/{id}`
- `GET/POST/PATCH/DELETE /wedding/tasks`, `/wedding/guests`
- `GET/PUT /pregnancy`, `GET/PUT /pregnancy/logs`
- `GET /share`, `POST /share/invite`, `POST /share/accept`, `PUT /share/sections`, `DELETE /share` (cabut akses)
- `GET /shared-with-me` (bagian yang dibagikan pasangan ke saya)

### Keamanan
- Satu fungsi pusat `can_access(user, owner_id, section, need_edit)` dipakai semua endpoint: pemilik selalu boleh, pasangan hanya bila share `active`, bagian dicentang, dan izin cukup.
- Item dengan `is_private = true` tidak pernah dikirim ke pasangan, walaupun bagiannya dibagikan.
- `reflection` dan `wishlist` ditolak di sisi server untuk dibagikan, bukan hanya disembunyikan di UI.
- Bagian `pregnancy` hanya bisa diaktifkan bila `health_confirmed_at` terisi, dan izinnya dipaksa `view`.
- Token undangan disimpan sebagai hash, sekali pakai, kedaluwarsa 48 jam.
- Pencatatan transaksi dari pembayaran vendor selalu masuk ke dompet milik user yang menekan tombol.

---

## 8. Usulan Urutan Pengerjaan

1. **Tahap 1 (cepat terasa):** Do & Don't, Hal Penting tentang Dia, Tanggal Spesial.
2. **Tahap 2:** Budget Nikah pribadi (pos, vendor, pembayaran, Dana Nikah).
3. **Tahap 3:** Pengaturan Berbagi (undang pasangan, pilih bagian & izin, kunci per item), Checklist Nikah, Daftar Tamu.
4. **Tahap 4:** Ide Kencan & Wishlist, Catatan Kesepakatan & Refleksi, Template Fokus.
5. **Tahap 5 (hamil):** Program Hamil, Tracker Kehamilan, Budget Bayi, Jadwal Kontrol & Imunisasi.
