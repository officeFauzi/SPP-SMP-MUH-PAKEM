export type NavTab =
  | 'ringkasan'
  | 'pembayaran'
  | 'siswa'
  | 'laporan'
  | 'pengaturan';

export type PaymentMethod = 'Tunai' | 'Transfer Bank' | 'QRIS';

export type StudentStatus = 'Aktif' | 'Lulus' | 'Pindah';

export interface SchoolSettings {
  namaSekolah: string;
  alamatSekolah: string;
  teleponSekolah: string;
  tahunAjaran: string;
  nominalSppDefault: number;
  namaBendahara: string;
  logoUrl?: string;
}

export interface StudentRecord {
  rowIndex: number; // 1-based row index in Google Sheet
  nis: string;
  namaLengkap: string;
  kelas: string;
  namaWali: string;
  noHpWali: string;
  nominalSpp: number;
  status: StudentStatus;
}

export interface SppPaymentRecord {
  rowIndex: number;
  idTransaksi: string;
  tanggalBayar: string; // YYYY-MM-DD
  nis: string;
  namaSiswa: string;
  kelas: string;
  bulan: string; // e.g. 'Juli', 'Agustus', ...
  tahunAjaran: string; // e.g. '2026/2027'
  nominal: number;
  metode: PaymentMethod;
  petugas: string;
  catatan: string;
}

export interface ActivityTypeRecord {
  rowIndex: number;
  idKegiatan: string;
  namaKegiatan: string;
  kategori: string;
  nominal: number;
  batasBayar: string; // YYYY-MM-DD or empty
  targetKelas: string; // 'Semua Kelas' or specific class
  keterangan: string;
}

export interface ActivityPaymentRecord {
  rowIndex: number;
  idTransaksi: string;
  tanggalBayar: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  idKegiatan: string;
  namaKegiatan: string;
  nominal: number;
  metode: PaymentMethod;
  petugas: string;
  catatan: string;
}

export interface SpreadsheetInfo {
  spreadsheetId: string;
  title: string;
  url: string;
  sheetNames: string[];
}

export interface SchoolData {
  settings: SchoolSettings;
  students: StudentRecord[];
  sppPayments: SppPaymentRecord[];
  activities: ActivityTypeRecord[];
  activityPayments: ActivityPaymentRecord[];
}

export interface ReceiptItem {
  kategori: 'SPP' | 'Kegiatan';
  label: string;
  nominal: number;
}

export interface ReceiptData {
  jenis: 'SPP' | 'Kegiatan' | 'Gabungan';
  idTransaksi: string;
  tanggalBayar: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  metode: PaymentMethod;
  petugas: string;
  catatan: string;
  items: ReceiptItem[];
  total: number;
}

export interface GroupedTransaction {
  groupId: string;
  jenis: 'SPP' | 'Kegiatan' | 'Gabungan';
  tanggalBayar: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  metode: PaymentMethod;
  petugas: string;
  catatan: string;
  total: number;
  items: ReceiptItem[];
  sppRows: SppPaymentRecord[];
  activityRows: ActivityPaymentRecord[];
}

export interface ConfirmState {
  open: boolean;
  title: string;
  description: string;
  details?: { label: string; value: string }[];
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}
