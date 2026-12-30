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
import {
  getDefaultAcademicYear,
  normalizeSheetDate,
  parseNumber,
} from '../utils/format';

export const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const TAB_SETTINGS = 'Pengaturan';
export const TAB_STUDENTS = 'Data_Siswa';
export const TAB_SPP = 'Pembayaran_SPP';
export const TAB_ACTIVITIES = 'Jenis_Kegiatan';
export const TAB_ACTIVITY_PAYMENTS = 'Pembayaran_Kegiatan';

export const REQUIRED_TABS = [
  TAB_SETTINGS,
  TAB_STUDENTS,
  TAB_SPP,
  TAB_ACTIVITIES,
  TAB_ACTIVITY_PAYMENTS,
] as const;

export const HEADERS_SETTINGS = ['Kunci', 'Nilai'];
export const HEADERS_STUDENTS = [
  'NIS',
  'Nama Lengkap',
  'Kelas',
  'Nama Wali',
  'No HP Wali',
  'Nominal SPP',
  'Status',
];
export const HEADERS_SPP = [
  'ID Transaksi',
  'Tanggal Bayar',
  'NIS',
  'Nama Siswa',
  'Kelas',
  'Bulan',
  'Tahun Ajaran',
  'Nominal',
  'Metode',
  'Petugas',
  'Catatan',
];
export const HEADERS_ACTIVITIES = [
  'ID Kegiatan',
  'Nama Kegiatan',
  'Kategori',
  'Nominal',
  'Batas Bayar',
  'Target Kelas',
  'Keterangan',
];
export const HEADERS_ACTIVITY_PAYMENTS = [
  'ID Transaksi',
  'Tanggal Bayar',
  'NIS',
  'Nama Siswa',
  'Kelas',
  'ID Kegiatan',
  'Nama Kegiatan',
  'Nominal',
  'Metode',
  'Petugas',
  'Catatan',
];

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

async function sheetsRequest<T>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Permintaan ke Google Sheets gagal (${res.status}).`;
    try {
      const body = await res.json();
      if (body?.error?.message) {
        message = body.error.message;
      }
    } catch {
      // ignore json parse error
    }
    if (res.status === 401) {
      message = 'Sesi Google Anda berakhir. Silakan masuk kembali.';
    } else if (res.status === 403) {
      message =
        'Akun Google Anda tidak memiliki izin akses edit pada spreadsheet ini.';
    } else if (res.status === 404) {
      message = 'Spreadsheet tidak ditemukan. Periksa kembali tautan atau ID spreadsheet.';
    }
    throw new SheetsApiError(message, res.status);
  }

  return (await res.json()) as T;
}

interface RawSpreadsheetMeta {
  spreadsheetId: string;
  properties: { title: string };
  spreadsheetUrl: string;
  sheets: { properties: { sheetId: number; title: string } }[];
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  token: string
): Promise<{ info: SpreadsheetInfo; sheetIdMap: Record<string, number> }> {
  const meta = await sheetsRequest<RawSpreadsheetMeta>(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title)`,
    token
  );
  const sheetIdMap: Record<string, number> = {};
  const sheetNames: string[] = [];
  for (const s of meta.sheets || []) {
    sheetIdMap[s.properties.title] = s.properties.sheetId;
    sheetNames.push(s.properties.title);
  }
  return {
    info: {
      spreadsheetId: meta.spreadsheetId,
      title: meta.properties.title,
      url:
        meta.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
      sheetNames,
    },
    sheetIdMap,
  };
}

function buildSettingsRows(settings: SchoolSettings): string[][] {
  const safeLogoUrl =
    settings.logoUrl && /^https?:\/\//i.test(settings.logoUrl.trim())
      ? settings.logoUrl.trim()
      : '';
  return [
    HEADERS_SETTINGS,
    ['namaSekolah', settings.namaSekolah],
    ['alamatSekolah', settings.alamatSekolah],
    ['teleponSekolah', settings.teleponSekolah],
    ['tahunAjaran', settings.tahunAjaran],
    ['nominalSppDefault', String(settings.nominalSppDefault)],
    ['namaBendahara', settings.namaBendahara],
    ['logoUrl', safeLogoUrl],
  ];
}

function tabHeaders(tabName: string): string[] {
  switch (tabName) {
    case TAB_SETTINGS:
      return HEADERS_SETTINGS;
    case TAB_STUDENTS:
      return HEADERS_STUDENTS;
    case TAB_SPP:
      return HEADERS_SPP;
    case TAB_ACTIVITIES:
      return HEADERS_ACTIVITIES;
    case TAB_ACTIVITY_PAYMENTS:
      return HEADERS_ACTIVITY_PAYMENTS;
    default:
      return [];
  }
}

export async function createSchoolSpreadsheet(
  title: string,
  settings: SchoolSettings,
  token: string
): Promise<SpreadsheetInfo> {
  const payload = {
    properties: {
      title: title.trim() || `Administrasi SPP - ${settings.namaSekolah}`,
      locale: 'id_ID',
    },
    sheets: REQUIRED_TABS.map((name, idx) => ({
      properties: {
        title: name,
        index: idx,
        gridProperties: { frozenRowCount: 1 },
      },
    })),
  };

  const created = await sheetsRequest<RawSpreadsheetMeta>(SHEETS_BASE, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const spreadsheetId = created.spreadsheetId;
  const headerUpdates = [
    { range: `'${TAB_SETTINGS}'!A1:B8`, values: buildSettingsRows(settings) },
    { range: `'${TAB_STUDENTS}'!A1:G1`, values: [HEADERS_STUDENTS] },
    { range: `'${TAB_SPP}'!A1:K1`, values: [HEADERS_SPP] },
    { range: `'${TAB_ACTIVITIES}'!A1:G1`, values: [HEADERS_ACTIVITIES] },
    { range: `'${TAB_ACTIVITY_PAYMENTS}'!A1:K1`, values: [HEADERS_ACTIVITY_PAYMENTS] },
  ];

  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: headerUpdates,
      }),
    }
  );

  // Format header row styling (blue SMP theme)
  const formatRequests = (created.sheets || []).map((s) => ({
    repeatCell: {
      range: {
        sheetId: s.properties.sheetId,
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.114, green: 0.306, blue: 0.847 },
          textFormat: {
            bold: true,
            foregroundColor: { red: 1, green: 1, blue: 1 },
          },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  }));

  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requests: formatRequests }),
    }
  );

  return {
    spreadsheetId,
    title: created.properties.title,
    url:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames: REQUIRED_TABS.slice(),
  };
}

export async function initializeMissingTabs(
  spreadsheetId: string,
  existingNames: string[],
  defaultSettings: SchoolSettings,
  token: string
): Promise<SpreadsheetInfo> {
  const missing = REQUIRED_TABS.filter((name) => !existingNames.includes(name));
  if (missing.length > 0) {
    const addRes = await sheetsRequest<{
      replies: { addSheet: { properties: { sheetId: number; title: string } } }[];
    }>(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, token, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: {
            properties: { title, gridProperties: { frozenRowCount: 1 } },
          },
        })),
      }),
    });

    const dataUpdates = missing.map((name) =>
      name === TAB_SETTINGS
        ? { range: `'${TAB_SETTINGS}'!A1:B8`, values: buildSettingsRows(defaultSettings) }
        : { range: `'${name}'!A1`, values: [tabHeaders(name)] }
    );

    await sheetsRequest(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: dataUpdates,
        }),
      }
    );

    const styleRequests = (addRes.replies || []).map((r) => ({
      repeatCell: {
        range: {
          sheetId: r.addSheet.properties.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.114, green: 0.306, blue: 0.847 },
            textFormat: {
              bold: true,
              foregroundColor: { red: 1, green: 1, blue: 1 },
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

    if (styleRequests.length > 0) {
      await sheetsRequest(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ requests: styleRequests }),
        }
      );
    }
  }

  const { info } = await getSpreadsheetMetadata(spreadsheetId, token);
  return info;
}

export async function fetchAllSchoolData(
  spreadsheetId: string,
  token: string,
  fallbackSchoolName = 'SMP Anda'
): Promise<{ data: SchoolData; info: SpreadsheetInfo; sheetIdMap: Record<string, number> }> {
  const { info, sheetIdMap } = await getSpreadsheetMetadata(spreadsheetId, token);
  const rangesToFetch = REQUIRED_TABS.filter((t) => info.sheetNames.includes(t));

  const defaultSettings: SchoolSettings = {
    namaSekolah: fallbackSchoolName,
    alamatSekolah: '',
    teleponSekolah: '',
    tahunAjaran: getDefaultAcademicYear(),
    nominalSppDefault: 250000,
    namaBendahara: '',
    logoUrl: '',
  };

  if (rangesToFetch.length === 0) {
    return {
      info,
      sheetIdMap,
      data: {
        settings: defaultSettings,
        students: [],
        sppPayments: [],
        activities: [],
        activityPayments: [],
      },
    };
  }

  const query = rangesToFetch
    .map((tab) => `ranges=${encodeURIComponent(`'${tab}'!A1:K5000`)}`)
    .join('&');

  const batch = await sheetsRequest<{
    valueRanges: { range: string; values?: (string | number)[][] }[];
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${query}&valueRenderOption=FORMATTED_VALUE`,
    token
  );

  const byTab: Record<string, (string | number)[][]> = {};
  rangesToFetch.forEach((tab, idx) => {
    byTab[tab] = batch.valueRanges?.[idx]?.values ?? [];
  });

  // 1. Settings
  const settings = { ...defaultSettings };
  const settingsRows = byTab[TAB_SETTINGS] ?? [];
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

  // 2. Students
  const students: StudentRecord[] = [];
  const studentRows = byTab[TAB_STUDENTS] ?? [];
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

  // 3. SPP Payments
  const sppPayments: SppPaymentRecord[] = [];
  const sppRows = byTab[TAB_SPP] ?? [];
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

  // 4. Activity Types
  const activities: ActivityTypeRecord[] = [];
  const actRows = byTab[TAB_ACTIVITIES] ?? [];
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

  // 5. Activity Payments
  const activityPayments: ActivityPaymentRecord[] = [];
  const actPayRows = byTab[TAB_ACTIVITY_PAYMENTS] ?? [];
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

  return {
    info,
    sheetIdMap,
    data: {
      settings,
      students,
      sppPayments,
      activities,
      activityPayments,
    },
  };
}

export async function saveSchoolSettings(
  spreadsheetId: string,
  settings: SchoolSettings,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_SETTINGS}'!A1:B8`
    )}?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({ values: buildSettingsRows(settings) }),
    }
  );
}

export async function appendStudents(
  spreadsheetId: string,
  students: Omit<StudentRecord, 'rowIndex'>[],
  token: string
): Promise<void> {
  const values = students.map((s) => [
    s.nis,
    s.namaLengkap,
    s.kelas,
    s.namaWali,
    s.noHpWali,
    s.nominalSpp,
    s.status,
  ]);
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_STUDENTS}'!A:G`
    )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ values }),
    }
  );
}

export async function updateStudent(
  spreadsheetId: string,
  student: StudentRecord,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_STUDENTS}'!A${student.rowIndex}:G${student.rowIndex}`
    )}?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            student.nis,
            student.namaLengkap,
            student.kelas,
            student.namaWali,
            student.noHpWali,
            student.nominalSpp,
            student.status,
          ],
        ],
      }),
    }
  );
}

export async function appendSppPayments(
  spreadsheetId: string,
  payments: Omit<SppPaymentRecord, 'rowIndex'>[],
  token: string
): Promise<void> {
  const values = payments.map((p) => [
    p.idTransaksi,
    normalizeSheetDate(p.tanggalBayar),
    p.nis,
    p.namaSiswa,
    p.kelas,
    p.bulan,
    p.tahunAjaran,
    p.nominal,
    p.metode,
    p.petugas,
    p.catatan,
  ]);
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_SPP}'!A:K`
    )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ values }),
    }
  );
}

export async function appendActivity(
  spreadsheetId: string,
  activity: Omit<ActivityTypeRecord, 'rowIndex'>,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_ACTIVITIES}'!A:G`
    )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            activity.idKegiatan,
            activity.namaKegiatan,
            activity.kategori,
            activity.nominal,
            normalizeSheetDate(activity.batasBayar),
            activity.targetKelas,
            activity.keterangan,
          ],
        ],
      }),
    }
  );
}

export async function updateActivity(
  spreadsheetId: string,
  activity: ActivityTypeRecord,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_ACTIVITIES}'!A${activity.rowIndex}:G${activity.rowIndex}`
    )}?valueInputOption=RAW`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            activity.idKegiatan,
            activity.namaKegiatan,
            activity.kategori,
            activity.nominal,
            normalizeSheetDate(activity.batasBayar),
            activity.targetKelas,
            activity.keterangan,
          ],
        ],
      }),
    }
  );
}

export async function appendActivityPayment(
  spreadsheetId: string,
  payment: Omit<ActivityPaymentRecord, 'rowIndex'>,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_ACTIVITY_PAYMENTS}'!A:K`
    )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            payment.idTransaksi,
            normalizeSheetDate(payment.tanggalBayar),
            payment.nis,
            payment.namaSiswa,
            payment.kelas,
            payment.idKegiatan,
            payment.namaKegiatan,
            payment.nominal,
            payment.metode,
            payment.petugas,
            payment.catatan,
          ],
        ],
      }),
    }
  );
}

export async function deleteSheetRow(
  spreadsheetId: string,
  sheetId: number,
  rowIndex1Based: number,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowIndex1Based - 1,
                endIndex: rowIndex1Based,
              },
            },
          },
        ],
      }),
    }
  );
}

export async function deleteMultipleSheetRows(
  spreadsheetId: string,
  deletions: { sheetId: number; rowIndex: number }[],
  token: string
): Promise<void> {
  // Sort descending by rowIndex so earlier deletions don't shift later indices
  const sorted = [...deletions].sort((a, b) => b.rowIndex - a.rowIndex);
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: sorted.map((d) => ({
          deleteDimension: {
            range: {
              sheetId: d.sheetId,
              dimension: 'ROWS',
              startIndex: d.rowIndex - 1,
              endIndex: d.rowIndex,
            },
          },
        })),
      }),
    }
  );
}
