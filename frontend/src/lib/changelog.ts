export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION = '2027.01.01.2';
export const SEEN_VERSION_KEY = 'assisthantu_seen_version';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '2027.01.01.2',
    date: '1 Jan 2027',
    title: 'Home Command Center Adaptif, Emas/Perak Live & Dropdown Custom',
    highlights: [
      'Home (Dashboard) diperbarui jadi Command Center padat yang otomatis menyesuaikan template aktif (All-in-One, Keuangan, Wealth, Workspace, Harian) lengkap dengan KPI, bar arus kas, alokasi aset, To-Do hari ini, watchlist saham, target tabungan, langganan, agenda, dan karier.',
      'Harga Emas & Perak Dunia live (gold-api.com + kurs USD/IDR real-time) langsung tampil di Home dan tab Investasi dengan hitung otomatis untung/rugi (P/L) per gram.',
      'Form tambah/edit Investasi kini adaptif sesuai jenis aset (Emas, Perak, Obligasi, Deposito, Reksadana) dan Emas/Perak otomatis dinamai dari berat gram tanpa perlu ketik nama.',
      'Seluruh dropdown di aplikasi diganti custom dropdown setema Light/Dark (portal, auto-flip di modal, dukungan keyboard penuh).',
      'Profil & sapaan pribadi sekarang fokus menanyakan nama panggilan saja (bisa diedit kapan saja di Home atau Settings), serta efek blur privasi dibuat lebih lembut.',
      'Audit UI menyeluruh: hapus sisa ikon generik & emoji dekoratif, tambah indikator fokus keyboard, dan naikkan ukuran teks metadata minimal 11px agar nyaman dibaca di HP.',
      'Career Tracker dan List Loker disatukan dalam satu tab Karier di halaman Aktivitas.',
    ],
  },
  {
    version: '2027.01.01',
    date: '1 Jan 2027',
    title: 'Profil Pribadi, Aktivitas & To-Do 4 Kuadran, serta UI Lebih Ringkas',
    highlights: [
      'Profil & Sapaan Pribadi: atur nama panggilan di Beranda (bisa diedit kapan saja).',
      'Workspace berubah jadi Aktivitas dengan tab To-Do Harian (Matriks Prioritas 4 Kuadran otomatis + koreksi manual) dan progres X/Y Selesai.',
      'Halaman Money kini menampilkan grid 4x2 Semua Fitur Keuangan agar Langganan, Goals, Split/Utang, dan Investasi langsung terlihat.',
      'Header mobile diringkas menjadi Search dan Menu Cepat, serta Settings dibagi 4 tab ringkas dengan kustomisasi Menu Bawah (Bottom Nav).',
      'Notes disatukan dalam satu lembar catatan utuh dan Idea Vault lebih ramah pengguna baru.',
    ],
  },
  {
    version: '2026.12.31',
    date: '31 Des 2026',
    title: 'UI Lebih Ringkas, Kustomisasi Menu Bawah & Panduan Interaktif',
    highlights: [
      'Header atas diringkas menjadi Search dan Menu Cepat agar tidak ramai.',
      'Menu Bawah HP (Bottom Nav) kini bisa dipilih (2-5 tab) dan diurutkan sendiri di Settings -> Kustomisasi UI.',
      'Panduan interaktif (Spotlight Tour) menjelaskan fungsi tiap bagian aplikasi dan bisa diputar ulang kapan saja.',
      'Halaman Settings dirapikan menjadi 4 tab: Kustomisasi UI, Notifikasi, Data & Backup, dan Akun & Aplikasi.',
    ],
  },
  {
    version: '2026.12.29.3',
    date: '29 Des 2026',
    title: 'Ruang Bersama Dipindahkan ke Love + Hapus Massal',
    highlights: [
      'Tab Berbagi baru di For Relationship: buat ruang bersama, undang email, lalu centang bagian mana saja yang ingin di-share (Lihat atau Edit).',
      'Ruang bersama kini bisa dihapus satuan maupun hapus massal (bulk delete) dengan satu konfirmasi.',
      'Data Kalkulator & Info Hamil tetap dibatasi hanya izin Lihat saat dibagikan.',
    ],
  },
  {
    version: '2026.12.29.2',
    date: '29 Des 2026',
    title: 'Fitur Baru: For Relationship (Love)',
    highlights: [
      'Tab Pacaran: catatan Do & Don\'t dua kolom dengan bintang, Hal Penting tentang Dia (Love Map), dan Tanggal Spesial.',
      'Tab Ide Kencan: daftar rencana kencan dengan estimasi biaya dan tombol Acak Ide Kencan.',
      'Tab Menikah: Budget Nikah dengan total otomatis, kolom penanggung, pos bawaan, dan Checklist linimasa.',
      'Tab Hamil: kalkulator usia kehamilan & HPL dari HPHT dengan tautan ke Kalender & Log Siklus.',
      'Bisa dibuka lewat sidebar Tools & Alat Lokal, ikon Tools di HP/PWA, atau Pencarian Global (Ctrl+K).',
    ],
  },
  {
    version: '2026.12.29',
    date: '29 Des 2026',
    title: 'Halaman Tools, Notifikasi Update & Fitur Roadmap Lengkap',
    highlights: [
      'Halaman Tools (/tools) agar Watermark KTP dan alat lokal mudah dibuka dari HP maupun desktop.',
      'Notifikasi "Update Baru" otomatis muncul di PWA setiap kali ada fitur baru.',
      'Transaksi berulang otomatis, input cepat bahasa alami ("kopi 25rb gopay"), dan grafik tren Net Worth.',
      'Ekspor CSV/JSON, impor mutasi CSV dengan pemetaan kolom, dan antrean offline.',
      'Template catatan (Notulen Rapat, Jurnal Harian, Rencana Belanja) + wikilink [[Judul]].',
      'Pencarian global (Ctrl+K), tugas kalender, log harian siklus, riwayat/dividen saham, dan Ruang Bersama.',
      'Code splitting per halaman sehingga muat awal lebih ringan di HP.',
    ],
  },
];

export function hasUnseenUpdate(): boolean {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY) !== APP_VERSION;
  } catch {
    return false;
  }
}

export function markUpdateSeen(): void {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}
