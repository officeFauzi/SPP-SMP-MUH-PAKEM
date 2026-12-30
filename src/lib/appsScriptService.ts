import {
  ActivityPaymentRecord,
  ActivityTypeRecord,
  PaymentMethod,
  SchoolData,
  SchoolSettings,
  SpreadsheetInfo,
  SppPaymentRecord,
  StudentRecord,
  StudentStatus,
} from '../types';
import { getDefaultAcademicYear, normalizeSheetDate, parseNumber } from '../utils/format';

export const APPS_SCRIPT_STORAGE_KEY = 'kassekolah_apps_script_url';

export const APPS_SCRIPT_TEMPLATE = `// Kode Penghubung KasSekolah -> Google Sheets (Tanpa Pop-up Login)
// Cara pasang:
// 1. Buka Google Sheets Anda -> menu Ekstensi -> Apps Script
// 2. Hapus isi lama, tempel semua kode ini -> klik Simpan (Ctrl+S)
// 3. Klik Terapkan -> Deployment baru -> pilih jenis "Aplikasi web"
// 4. Jalankan sebagai: "Saya" | Yang memiliki akses: "Siapa saja"
// 5. Klik Terapkan -> Salin URL Aplikasi Web (/exec) ke KasSekolah

const TABS = {
  Pengaturan: ['Kunci', 'Nilai'],
  Data_Siswa: ['NIS', 'Nama Lengkap', 'Kelas', 'Nama Wali', 'No HP Wali', 'Nominal SPP', 'Status'],
  Pembayaran_SPP: ['ID Transaksi', 'Tanggal Bayar', 'NIS', 'Nama Siswa', 'Kelas', 'Bulan', 'Tahun Ajaran', 'Nominal', 'Metode', 'Petugas', 'Catatan'],
  Jenis_Kegiatan: ['ID Kegiatan', 'Nama Kegiatan', 'Kategori', 'Nominal', 'Batas Bayar', 'Target Kelas', 'Keterangan'],
  Pembayaran_Kegiatan: ['ID Transaksi', 'Tanggal Bayar', 'NIS', 'Nama Siswa', 'Kelas', 'ID Kegiatan', 'Nama Kegiatan', 'Nominal', 'Metode', 'Petugas', 'Catatan'],
};

function ensureTabs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
    } else if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
    }
  });
  return ss;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readAll() {
  const ss = ensureTabs();
  const data = {};
  Object.keys(TABS).forEach((name) => {
    const sh = ss.getSheetByName(name);
    const values = sh.getDataRange().getDisplayValues();
    data[name] = values;
  });
  return {
    ok: true,
    info: {
      spreadsheetId: ss.getId(),
      title: ss.getName(),
      url: ss.getUrl(),
      sheetNames: ss.getSheets().map((s) => s.getName()),
    },
    tabs: data,
  };
}

function doGet() {
  try {
    return jsonOut(readAll());
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = ensureTabs();
    const action = body.action;

    if (action === 'read') {
      return jsonOut(readAll());
    }
    if (action === 'saveSettings') {
      const sh = ss.getSheetByName('Pengaturan');
      sh.clearContents();
      sh.getRange(1, 1, body.rows.length, body.rows[0].length).setValues(body.rows);
      return jsonOut(readAll());
    }
    if (action === 'appendRows') {
      const sh = ss.getSheetByName(body.tab);
      if (body.rows && body.rows.length > 0) {
        const startRow = sh.getLastRow() + 1;
        sh.getRange(startRow, 1, body.rows.length, body.rows[0].length)
          .setNumberFormat('@')
          .setValues(body.rows.map((r) => r.map((v) => String(v ?? ''))));
      }
      return jsonOut(readAll());
    }
    if (action === 'updateRow') {
      const sh = ss.getSheetByName(body.tab);
      sh.getRange(body.rowIndex, 1, 1, body.row.length)
        .setNumberFormat('@')
        .setValues([body.row.map((v) => String(v ?? ''))]);
      return jsonOut(readAll());
    }
    if (action === 'deleteRows') {
      const deletions = (body.deletions || []).sort((a, b) => b.rowIndex - a.rowIndex);
      deletions.forEach((d) => {
        const sh = ss.getSheetByName(d.tab);
        if (sh && d.rowIndex > 1 && d.rowIndex <= sh.getLastRow()) {
          sh.deleteRow(d.rowIndex);
        }
      });
      return jsonOut(readAll());
    }
    return jsonOut({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}`;

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(?:\?.*)?$/.test(
    trimmed
  );
}

export interface RawAppsScriptResponse {
  ok: boolean;
  error?: string;
  info?: SpreadsheetInfo;
  tabs?: Record<string, (string | number)[][]>;
}

export function parseAppsScriptTabs(
  tabs: Record<string, (string | number)[][]>,
  fallbackSchoolName = 'SMP Anda'
): SchoolData {
  const settings: SchoolSettings = {
    namaSekolah: fallbackSchoolName,
    alamatSekolah: '',
    teleponSekolah: '',
    tahunAjaran: getDefaultAcademicYear(),
    nominalSppDefault: 250000,
    namaBendahara: '',
    logoUrl: '',
  };

  const settingsRows = tabs['Pengaturan'] ?? [];
  for (let i = 1; i < settingsRows.length; i++) {
    const key = String(settingsRows[i]?.[0] ?? '').trim();
    const val = String(settingsRows[i]?.[1] ?? '').trim();
    if (key === 'namaSekolah' && val) settings.namaSekolah = val;
    if (key === 'alamatSekolah') settings.alamatSekolah = val;
    if (key === 'teleponSekolah') settings.teleponSekolah = val;
    if (key === 'tahunAjaran' && val) settings.tahunAjaran = val;
    if (key === 'nominalSppDefault') settings.nominalSppDefault = parseNumber(val) || 250000;
    if (key === 'namaBendahara') settings.namaBendahara = val;
    if (key === 'logoUrl') settings.logoUrl = /^https?:\/\//i.test(val) ? val : '';
  }

  const students: StudentRecord[] = [];
  const studentRows = tabs['Data_Siswa'] ?? [];
  for (let i = 1; i < studentRows.length; i++) {
    const r = studentRows[i] ?? [];
    const nis = String(r[0] ?? '').trim();
    const nama = String(r[1] ?? '').trim();
    if (!nis && !nama) continue;
    const rawStatus = String(r[6] ?? 'Aktif').trim();
    const status: StudentStatus =
      rawStatus === 'Lulus' || rawStatus === 'Pindah' ? rawStatus : 'Aktif';
    students.push({
      rowIndex: i + 1,
      nis,
      namaLengkap: nama,
      kelas: String(r[2] ?? '').trim(),
      namaWali: String(r[3] ?? '').trim(),
      noHpWali: String(r[4] ?? '').trim(),
      nominalSpp: parseNumber(r[5]) || settings.nominalSppDefault,
      status,
    });
  }

  const sppPayments: SppPaymentRecord[] = [];
  const sppRows = tabs['Pembayaran_SPP'] ?? [];
  for (let i = 1; i < sppRows.length; i++) {
    const r = sppRows[i] ?? [];
    const idTx = String(r[0] ?? '').trim();
    const nis = String(r[2] ?? '').trim();
    if (!idTx && !nis) continue;
    const rawMetode = String(r[8] ?? 'Tunai').trim();
    const metode: PaymentMethod =
      rawMetode === 'Transfer Bank' || rawMetode === 'QRIS' ? rawMetode : 'Tunai';
    sppPayments.push({
      rowIndex: i + 1,
      idTransaksi: idTx,
      tanggalBayar: normalizeSheetDate(r[1]),
      nis,
      namaSiswa: String(r[3] ?? '').trim(),
      kelas: String(r[4] ?? '').trim(),
      bulan: String(r[5] ?? '').trim(),
      tahunAjaran: String(r[6] ?? settings.tahunAjaran).trim(),
      nominal: parseNumber(r[7]),
      metode,
      petugas: String(r[9] ?? '').trim(),
      catatan: String(r[10] ?? '').trim(),
    });
  }

  const activities: ActivityTypeRecord[] = [];
  const actRows = tabs['Jenis_Kegiatan'] ?? [];
  for (let i = 1; i < actRows.length; i++) {
    const r = actRows[i] ?? [];
    const idKeg = String(r[0] ?? '').trim();
    const namaKeg = String(r[1] ?? '').trim();
    if (!idKeg && !namaKeg) continue;
    activities.push({
      rowIndex: i + 1,
      idKegiatan: idKeg,
      namaKegiatan: namaKeg,
      kategori: String(r[2] ?? 'Lainnya').trim(),
      nominal: parseNumber(r[3]),
      batasBayar: normalizeSheetDate(r[4]),
      targetKelas: String(r[5] ?? 'Semua Kelas').trim() || 'Semua Kelas',
      keterangan: String(r[6] ?? '').trim(),
    });
  }

  const activityPayments: ActivityPaymentRecord[] = [];
  const actPayRows = tabs['Pembayaran_Kegiatan'] ?? [];
  for (let i = 1; i < actPayRows.length; i++) {
    const r = actPayRows[i] ?? [];
    const idTx = String(r[0] ?? '').trim();
    const nis = String(r[2] ?? '').trim();
    if (!idTx && !nis) continue;
    const rawMetode = String(r[8] ?? 'Tunai').trim();
    const metode: PaymentMethod =
      rawMetode === 'Transfer Bank' || rawMetode === 'QRIS' ? rawMetode : 'Tunai';
    activityPayments.push({
      rowIndex: i + 1,
      idTransaksi: idTx,
      tanggalBayar: normalizeSheetDate(r[1]),
      nis,
      namaSiswa: String(r[3] ?? '').trim(),
      kelas: String(r[4] ?? '').trim(),
      idKegiatan: String(r[5] ?? '').trim(),
      namaKegiatan: String(r[6] ?? '').trim(),
      nominal: parseNumber(r[7]),
      metode,
      petugas: String(r[9] ?? '').trim(),
      catatan: String(r[10] ?? '').trim(),
    });
  }

  return { settings, students, sppPayments, activities, activityPayments };
}

async function callAppsScript(
  url: string,
  payload?: Record<string, unknown>
): Promise<{ data: SchoolData; info: SpreadsheetInfo }> {
  const res = payload
    ? await fetch(url.trim(), {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      })
    : await fetch(url.trim(), { method: 'GET', redirect: 'follow' });

  if (!res.ok) {
    throw new Error(
      `Gagal menghubungi Google Apps Script (status ${res.status}). Pastikan akses Web App diatur ke "Siapa saja".`
    );
  }

  let json: RawAppsScriptResponse;
  try {
    json = (await res.json()) as RawAppsScriptResponse;
  } catch {
    throw new Error(
      'Respon dari URL Apps Script bukan JSON. Pastikan kode sudah di-deploy sebagai "Aplikasi web" dengan akses "Siapa saja".'
    );
  }

  if (!json.ok || !json.info || !json.tabs) {
    throw new Error(json.error || 'Respon Google Apps Script tidak lengkap.');
  }

  return {
    info: json.info,
    data: parseAppsScriptTabs(json.tabs, json.info.title || 'SMP Anda'),
  };
}

export function fetchAppsScriptData(url: string) {
  return callAppsScript(url, { action: 'read' });
}

export function appsScriptSaveSettings(url: string, settings: SchoolSettings) {
  const safeLogoUrl =
    settings.logoUrl && /^https?:\/\//i.test(settings.logoUrl.trim())
      ? settings.logoUrl.trim()
      : '';
  return callAppsScript(url, {
    action: 'saveSettings',
    rows: [
      ['Kunci', 'Nilai'],
      ['namaSekolah', settings.namaSekolah],
      ['alamatSekolah', settings.alamatSekolah],
      ['teleponSekolah', settings.teleponSekolah],
      ['tahunAjaran', settings.tahunAjaran],
      ['nominalSppDefault', String(settings.nominalSppDefault)],
      ['namaBendahara', settings.namaBendahara],
      ['logoUrl', safeLogoUrl],
    ],
  });
}

export function appsScriptAppendRows(
  url: string,
  tab: string,
  rows: (string | number)[][]
) {
  return callAppsScript(url, { action: 'appendRows', tab, rows });
}

export function appsScriptUpdateRow(
  url: string,
  tab: string,
  rowIndex: number,
  row: (string | number)[]
) {
  return callAppsScript(url, { action: 'updateRow', tab, rowIndex, row });
}

export function appsScriptDeleteRows(
  url: string,
  deletions: { tab: string; rowIndex: number }[]
) {
  return callAppsScript(url, { action: 'deleteRows', deletions });
}
