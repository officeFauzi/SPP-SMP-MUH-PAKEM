import { SchoolData, SchoolSettings } from '../types';
import { getDefaultAcademicYear, getTodayISO, normalizeSheetDate } from '../utils/format';

export const LOCAL_DATA_STORAGE_KEY = 'kassekolah_local_data_v1';
export const CUSTOM_LOGO_STORAGE_KEY = 'kassekolah_custom_logo';

export const DEFAULT_LOCAL_SETTINGS: SchoolSettings = {
  namaSekolah: 'SMP Anda',
  alamatSekolah: '',
  teleponSekolah: '',
  tahunAjaran: getDefaultAcademicYear(),
  nominalSppDefault: 250000,
  namaBendahara: 'Bendahara Sekolah',
  logoUrl: '',
};

export function createEmptySchoolData(): SchoolData {
  return {
    settings: { ...DEFAULT_LOCAL_SETTINGS },
    students: [],
    sppPayments: [],
    activities: [],
    activityPayments: [],
  };
}

function reindexRows<T extends { rowIndex: number }>(items: T[]): T[] {
  return items.map((item, idx) => ({ ...item, rowIndex: idx + 2 }));
}

export function nextRowIndex<T extends { rowIndex: number }>(items: T[]): number {
  return items.reduce((max, item) => Math.max(max, item.rowIndex), 1) + 1;
}

export function loadLocalSchoolData(): SchoolData {
  try {
    const raw = localStorage.getItem(LOCAL_DATA_STORAGE_KEY);
    if (!raw) return createEmptySchoolData();
    const parsed = JSON.parse(raw) as Partial<SchoolData>;
    return normalizeSchoolData(parsed);
  } catch {
    return createEmptySchoolData();
  }
}

export function saveLocalSchoolData(data: SchoolData): void {
  try {
    localStorage.setItem(LOCAL_DATA_STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error(
      'Penyimpanan browser penuh atau diblokir. Simpan backup JSON dan bersihkan data lama terlebih dahulu.'
    );
  }
}

export function normalizeSchoolData(raw: Partial<SchoolData>): SchoolData {
  const settingsRaw = raw.settings ?? ({} as Partial<SchoolSettings>);
  const settings: SchoolSettings = {
    namaSekolah: String(settingsRaw.namaSekolah || DEFAULT_LOCAL_SETTINGS.namaSekolah),
    alamatSekolah: String(settingsRaw.alamatSekolah || ''),
    teleponSekolah: String(settingsRaw.teleponSekolah || ''),
    tahunAjaran: String(settingsRaw.tahunAjaran || DEFAULT_LOCAL_SETTINGS.tahunAjaran),
    nominalSppDefault: Number.isFinite(Number(settingsRaw.nominalSppDefault))
      ? Number(settingsRaw.nominalSppDefault)
      : DEFAULT_LOCAL_SETTINGS.nominalSppDefault,
    namaBendahara: String(settingsRaw.namaBendahara || DEFAULT_LOCAL_SETTINGS.namaBendahara),
    logoUrl: String(settingsRaw.logoUrl || ''),
  };

  const students = Array.isArray(raw.students)
    ? reindexRows(
        raw.students.map((s) => ({
          rowIndex: 0,
          nis: String(s.nis ?? '').trim(),
          namaLengkap: String(s.namaLengkap ?? '').trim(),
          kelas: String(s.kelas ?? '').trim(),
          namaWali: String(s.namaWali ?? '').trim(),
          noHpWali: String(s.noHpWali ?? '').trim(),
          nominalSpp: Number(s.nominalSpp) || 0,
          status:
            s.status === 'Lulus' || s.status === 'Pindah' ? s.status : ('Aktif' as const),
        }))
      )
    : [];

  const sppPayments = Array.isArray(raw.sppPayments)
    ? reindexRows(
        raw.sppPayments.map((p) => ({
          rowIndex: 0,
          idTransaksi: String(p.idTransaksi ?? '').trim(),
          tanggalBayar: normalizeSheetDate(p.tanggalBayar) || getTodayISO(),
          nis: String(p.nis ?? '').trim(),
          namaSiswa: String(p.namaSiswa ?? '').trim(),
          kelas: String(p.kelas ?? '').trim(),
          bulan: String(p.bulan ?? '').trim(),
          tahunAjaran: String(p.tahunAjaran ?? settings.tahunAjaran).trim(),
          nominal: Number(p.nominal) || 0,
          metode:
            p.metode === 'Transfer Bank' || p.metode === 'QRIS'
              ? p.metode
              : ('Tunai' as const),
          petugas: String(p.petugas ?? '').trim(),
          catatan: String(p.catatan ?? '').trim(),
        }))
      )
    : [];

  const activities = Array.isArray(raw.activities)
    ? reindexRows(
        raw.activities.map((a) => ({
          rowIndex: 0,
          idKegiatan: String(a.idKegiatan ?? '').trim(),
          namaKegiatan: String(a.namaKegiatan ?? '').trim(),
          kategori: String(a.kategori ?? 'Lainnya').trim(),
          nominal: Number(a.nominal) || 0,
          batasBayar: normalizeSheetDate(a.batasBayar),
          targetKelas: String(a.targetKelas ?? 'Semua Kelas').trim(),
          keterangan: String(a.keterangan ?? '').trim(),
        }))
      )
    : [];

  const activityPayments = Array.isArray(raw.activityPayments)
    ? reindexRows(
        raw.activityPayments.map((p) => ({
          rowIndex: 0,
          idTransaksi: String(p.idTransaksi ?? '').trim(),
          tanggalBayar: normalizeSheetDate(p.tanggalBayar) || getTodayISO(),
          nis: String(p.nis ?? '').trim(),
          namaSiswa: String(p.namaSiswa ?? '').trim(),
          kelas: String(p.kelas ?? '').trim(),
          idKegiatan: String(p.idKegiatan ?? '').trim(),
          namaKegiatan: String(p.namaKegiatan ?? '').trim(),
          nominal: Number(p.nominal) || 0,
          metode:
            p.metode === 'Transfer Bank' || p.metode === 'QRIS'
              ? p.metode
              : ('Tunai' as const),
          petugas: String(p.petugas ?? '').trim(),
          catatan: String(p.catatan ?? '').trim(),
        }))
      )
    : [];

  return {
    settings,
    students,
    sppPayments,
    activities,
    activityPayments,
  };
}

export interface BackupPayload {
  app: 'KasSekolah';
  version: 1;
  exportedAt: string;
  customLogo: string | null;
  data: SchoolData;
}

export function downloadBackupJson(data: SchoolData, customLogo: string | null): void {
  const payload: BackupPayload = {
    app: 'KasSekolah',
    version: 1,
    exportedAt: new Date().toISOString(),
    customLogo: customLogo || null,
    data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeSchool = (data.settings.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_');
  link.href = url;
  link.setAttribute('download', `Backup_KasSekolah_${safeSchool}_${getTodayISO()}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(rawText: string): {
  data: SchoolData;
  customLogo: string | null | undefined;
  exportedAt?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File backup tidak valid (format JSON rusak).');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Isi file backup tidak dikenali.');
  }

  const obj = parsed as Partial<BackupPayload> & Partial<SchoolData>;
  const dataSource = obj.data && typeof obj.data === 'object' ? obj.data : obj;

  if (
    !('students' in dataSource) &&
    !('sppPayments' in dataSource) &&
    !('settings' in dataSource)
  ) {
    throw new Error(
      'File JSON ini bukan backup dari aplikasi KasSekolah.'
    );
  }

  return {
    data: normalizeSchoolData(dataSource),
    customLogo: 'customLogo' in obj ? obj.customLogo ?? null : undefined,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
  };
}
