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

export const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const TAB_SETTINGS = 'Pengaturan';
export const TAB_STUDENTS = 'Data_Siswa';
export const TAB_SPP = 'Pembayaran_SPP';
export const TAB_ACTIVITIES = 'Jenis_Kegiatan';
export const TAB_ACTIVITY_PAYMENTS = 'Pembayaran_Kegiatan';

export const TAB_HEADERS: Record<string, string[]> = {
  [TAB_SETTINGS]: ['Kunci', 'Nilai'],
  [TAB_STUDENTS]: [
    'NIS',
    'Nama_Lengkap',
    'Kelas',
    'Nama_Wali',
    'No_HP_Wali',
    'Nominal_SPP',
    'Status',
  ],
  [TAB_SPP]: [
    'ID_Transaksi',
    'Tanggal_Bayar',
    'NIS',
    'Nama_Siswa',
    'Kelas',
    'Bulan',
    'Tahun_Ajaran',
    'Nominal',
    'Metode',
    'Petugas',
    'Catatan',
  ],
  [TAB_ACTIVITIES]: [
    'ID_Kegiatan',
    'Nama_Kegiatan',
    'Kategori',
    'Nominal',
    'Batas_Bayar',
    'Target_Kelas',
    'Keterangan',
  ],
  [TAB_ACTIVITY_PAYMENTS]: [
    'ID_Transaksi',
    'Tanggal_Bayar',
    'NIS',
    'Nama_Siswa',
    'Kelas',
    'ID_Kegiatan',
    'Nama_Kegiatan',
    'Nominal',
    'Metode',
    'Petugas',
    'Catatan',
  ],
};

export const REQUIRED_TABS = [
  TAB_SETTINGS,
  TAB_STUDENTS,
  TAB_SPP,
  TAB_ACTIVITIES,
  TAB_ACTIVITY_PAYMENTS,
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
      ...(options.headers ?? {}),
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
      message = 'Sesi masuk Google telah berakhir. Silakan masuk kembali.';
    } else if (res.status === 403) {
      message =
        'Akun Google Anda tidak memiliki izin akses edit pada spreadsheet ini.';
    } else if (res.status === 404) {
      message = 'Spreadsheet tidak ditemukan. Periksa kembali tautan atau ID spreadsheet.';
    }
    throw new SheetsApiError(message, res.status);
  }

  return res.json() as Promise<T>;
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
  for (const s of meta.sheets ?? []) {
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

function buildHeaderStyleRequests(sheetId: number, columnCount: number) {
  return [
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: columnCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.086, green: 0.396, blue: 0.204 }, // #166534
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 10,
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            padding: { top: 6, bottom: 6, left: 8, right: 8 },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,padding)',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
  ];
}

function settingsToRows(settings: SchoolSettings): string[][] {
  const rows: string[][] = [
    ['namaSekolah', settings.namaSekolah],
    ['alamatSekolah', settings.alamatSekolah],
    ['teleponSekolah', settings.teleponSekolah],
    ['tahunAjaran', settings.tahunAjaran],
    ['nominalSppDefault', String(settings.nominalSppDefault)],
    ['namaBendahara', settings.namaBendahara],
  ];
  if (settings.logoUrl && /^https?:\/\//i.test(settings.logoUrl.trim())) {
    rows.push(['logoUrl', settings.logoUrl.trim()]);
  }
  return rows;
}

export async function createSchoolSpreadsheet(
  title: string,
  initialSettings: SchoolSettings,
  token: string
): Promise<SpreadsheetInfo> {
  const createBody = {
    properties: { title: title.trim() || 'KasSekolah - Pembayaran SPP & Kegiatan' },
    sheets: REQUIRED_TABS.map((name, idx) => ({
      properties: {
        sheetId: idx + 1,
        title: name,
        gridProperties: {
          rowCount: 1000,
          columnCount: Math.max(TAB_HEADERS[name].length + 2, 8),
          frozenRowCount: 1,
        },
      },
    })),
  };

  const created = await sheetsRequest<RawSpreadsheetMeta>(SHEETS_BASE, token, {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const spreadsheetId = created.spreadsheetId;

  // Populate headers and initial settings
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          ...REQUIRED_TABS.map((tab) => ({
            range: `'${tab}'!A1`,
            values: [TAB_HEADERS[tab]],
          })),
          {
            range: `'${TAB_SETTINGS}'!A2`,
            values: settingsToRows(initialSettings),
          },
        ],
      }),
    }
  );

  // Format header rows cleanly
  const styleRequests = created.sheets.flatMap((s) =>
    buildHeaderStyleRequests(
      s.properties.sheetId,
      TAB_HEADERS[s.properties.title]?.length ?? 6
    )
  );
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requests: styleRequests }),
    }
  );

  return {
    spreadsheetId,
    title: created.properties.title,
    url:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames: REQUIRED_TABS,
  };
}

export async function initializeMissingTabs(
  spreadsheetId: string,
  existingSheetNames: string[],
  defaultSettings: SchoolSettings,
  token: string
): Promise<SpreadsheetInfo> {
  const missing = REQUIRED_TABS.filter((t) => !existingSheetNames.includes(t));
  if (missing.length > 0) {
    const addRes = await sheetsRequest<{
      replies: { addSheet?: { properties: { sheetId: number; title: string } } }[];
    }>(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, token, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: {
                rowCount: 1000,
                columnCount: Math.max(TAB_HEADERS[title].length + 2, 8),
                frozenRowCount: 1,
              },
            },
          },
        })),
      }),
    });

    const dataPayload = missing.map((tab) => ({
      range: `'${tab}'!A1`,
      values: [TAB_HEADERS[tab]],
    }));

    if (missing.includes(TAB_SETTINGS)) {
      dataPayload.push({
        range: `'${TAB_SETTINGS}'!A2`,
        values: settingsToRows(defaultSettings),
      });
    }

    await sheetsRequest(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: dataPayload,
        }),
      }
    );

    const styleReqs = (addRes.replies ?? [])
      .map((r) => r.addSheet?.properties)
      .filter((p): p is { sheetId: number; title: string } => Boolean(p))
      .flatMap((p) =>
        buildHeaderStyleRequests(p.sheetId, TAB_HEADERS[p.title]?.length ?? 6)
      );

    if (styleReqs.length > 0) {
      await sheetsRequest(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ requests: styleReqs }),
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
  fallbackSchoolName = 'Sekolah Anda'
): Promise<{ data: SchoolData; info: SpreadsheetInfo; sheetIdMap: Record<string, number> }> {
  const { info, sheetIdMap } = await getSpreadsheetMetadata(spreadsheetId, token);
  const existingTabs = REQUIRED_TABS.filter((t) => info.sheetNames.includes(t));

  const defaultSettings: SchoolSettings = {
    namaSekolah: fallbackSchoolName,
    alamatSekolah: '',
    teleponSekolah: '',
    tahunAjaran: getDefaultAcademicYear(),
    nominalSppDefault: 250000,
    namaBendahara: '',
  };

  if (existingTabs.length === 0) {
    return {
      data: {
        settings: defaultSettings,
        students: [],
        sppPayments: [],
        activities: [],
        activityPayments: [],
      },
      info,
      sheetIdMap,
    };
  }

  const queryRanges = existingTabs
    .map((t) => `ranges=${encodeURIComponent(`'${t}'!A1:M5000`)}`)
    .join('&');

  const batch = await sheetsRequest<{
    valueRanges: { range: string; values?: string[][] }[];
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${queryRanges}&valueRenderOption=UNFORMATTED_VALUE`,
    token
  );

  const byTab: Record<string, string[][]> = {};
  existingTabs.forEach((tab, idx) => {
    const rawRows = batch.valueRanges?.[idx]?.values ?? [];
    byTab[tab] = rawRows.map((row) => row.map((cell) => String(cell ?? '')));
  });

  // Parse settings
  const settings: SchoolSettings = { ...defaultSettings };
  for (const row of (byTab[TAB_SETTINGS] ?? []).slice(1)) {
    const key = (row[0] ?? '').trim();
    const val = (row[1] ?? '').trim();
    if (key === 'namaSekolah' && val) settings.namaSekolah = val;
    if (key === 'alamatSekolah') settings.alamatSekolah = val;
    if (key === 'teleponSekolah') settings.teleponSekolah = val;
    if (key === 'tahunAjaran' && val) settings.tahunAjaran = val;
    if (key === 'nominalSppDefault' && val) {
      const n = parseNumber(val);
      if (n >= 0) settings.nominalSppDefault = n;
    }
    if (key === 'namaBendahara') settings.namaBendahara = val;
    if (key === 'logoUrl' && /^https?:\/\//i.test(val)) settings.logoUrl = val;
  }

  // Parse students
  const students: StudentRecord[] = [];
  (byTab[TAB_STUDENTS] ?? []).slice(1).forEach((row, idx) => {
    const nis = (row[0] ?? '').trim();
    const namaLengkap = (row[1] ?? '').trim();
    if (!nis && !namaLengkap) return;
    const rawStatus = (row[6] ?? 'Aktif').trim();
    const status: StudentStatus =
      rawStatus === 'Lulus' || rawStatus === 'Pindah' ? rawStatus : 'Aktif';
    students.push({
      rowIndex: idx + 2,
      nis,
      namaLengkap,
      kelas: (row[2] ?? '').trim(),
      namaWali: (row[3] ?? '').trim(),
      noHpWali: (row[4] ?? '').trim(),
      nominalSpp: parseNumber(row[5]) || settings.nominalSppDefault,
      status,
    });
  });

  // Parse SPP payments
  const sppPayments: SppPaymentRecord[] = [];
  (byTab[TAB_SPP] ?? []).slice(1).forEach((row, idx) => {
    const idTransaksi = (row[0] ?? '').trim();
    const nis = (row[2] ?? '').trim();
    if (!idTransaksi && !nis) return;
    const metodeRaw = (row[8] ?? 'Tunai').trim();
    const metode: PaymentMethod =
      metodeRaw === 'Transfer Bank' || metodeRaw === 'QRIS' ? metodeRaw : 'Tunai';
    sppPayments.push({
      rowIndex: idx + 2,
      idTransaksi,
      tanggalBayar: normalizeSheetDate(row[1]),
      nis,
      namaSiswa: (row[3] ?? '').trim(),
      kelas: (row[4] ?? '').trim(),
      bulan: (row[5] ?? '').trim(),
      tahunAjaran: (row[6] ?? settings.tahunAjaran).trim(),
      nominal: parseNumber(row[7]),
      metode,
      petugas: (row[9] ?? '').trim(),
      catatan: (row[10] ?? '').trim(),
    });
  });

  // Parse activity types
  const activities: ActivityTypeRecord[] = [];
  (byTab[TAB_ACTIVITIES] ?? []).slice(1).forEach((row, idx) => {
    const idKegiatan = (row[0] ?? '').trim();
    const namaKegiatan = (row[1] ?? '').trim();
    if (!idKegiatan && !namaKegiatan) return;
    activities.push({
      rowIndex: idx + 2,
      idKegiatan,
      namaKegiatan,
      kategori: (row[2] ?? 'Lainnya').trim(),
      nominal: parseNumber(row[3]),
      batasBayar: normalizeSheetDate(row[4]),
      targetKelas: (row[5] ?? 'Semua Kelas').trim() || 'Semua Kelas',
      keterangan: (row[6] ?? '').trim(),
    });
  });

  // Parse activity payments
  const activityPayments: ActivityPaymentRecord[] = [];
  (byTab[TAB_ACTIVITY_PAYMENTS] ?? []).slice(1).forEach((row, idx) => {
    const idTransaksi = (row[0] ?? '').trim();
    const nis = (row[2] ?? '').trim();
    if (!idTransaksi && !nis) return;
    const metodeRaw = (row[8] ?? 'Tunai').trim();
    const metode: PaymentMethod =
      metodeRaw === 'Transfer Bank' || metodeRaw === 'QRIS' ? metodeRaw : 'Tunai';
    activityPayments.push({
      rowIndex: idx + 2,
      idTransaksi,
      tanggalBayar: normalizeSheetDate(row[1]),
      nis,
      namaSiswa: (row[3] ?? '').trim(),
      kelas: (row[4] ?? '').trim(),
      idKegiatan: (row[5] ?? '').trim(),
      namaKegiatan: (row[6] ?? '').trim(),
      nominal: parseNumber(row[7]),
      metode,
      petugas: (row[9] ?? '').trim(),
      catatan: (row[10] ?? '').trim(),
    });
  });

  return {
    data: { settings, students, sppPayments, activities, activityPayments },
    info,
    sheetIdMap,
  };
}

export async function saveSchoolSettings(
  spreadsheetId: string,
  settings: SchoolSettings,
  token: string
): Promise<void> {
  await sheetsRequest(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${TAB_SETTINGS}'!A1:B10`
    )}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [TAB_HEADERS[TAB_SETTINGS], ...settingsToRows(settings)],
      }),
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
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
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
    )}?valueInputOption=USER_ENTERED`,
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
    p.tanggalBayar,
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
            activity.batasBayar,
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
            activity.batasBayar,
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
            payment.tanggalBayar,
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
  rowIndex: number, // 1-based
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
                startIndex: rowIndex - 1,
                endIndex: rowIndex,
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
  if (deletions.length === 0) return;
  // Sort descending by rowIndex within each sheetId so earlier indices never shift
  const sorted = [...deletions].sort((a, b) => {
    if (a.sheetId !== b.sheetId) return a.sheetId - b.sheetId;
    return b.rowIndex - a.rowIndex;
  });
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
