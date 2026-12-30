import { jsPDF } from 'jspdf';
import {
  ActivityPaymentRecord,
  GroupedTransaction,
  ReceiptData,
  SchoolSettings,
  SppPaymentRecord,
} from '../types';

export const ACADEMIC_MONTHS = [
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
] as const;

export const SHORT_MONTHS: Record<string, string> = {
  Juli: 'Jul',
  Agustus: 'Agu',
  September: 'Sep',
  Oktober: 'Okt',
  November: 'Nov',
  Desember: 'Des',
  Januari: 'Jan',
  Februari: 'Feb',
  Maret: 'Mar',
  April: 'Apr',
  Mei: 'Mei',
  Juni: 'Jun',
};

export const PAYMENT_METHODS = ['Tunai', 'Transfer Bank', 'QRIS'] as const;

export const ACTIVITY_CATEGORIES = [
  'Kunjungan / Study Tour',
  'Seragam & Atribut',
  'Ujian & Evaluasi',
  'Ekstrakurikuler',
  'Pembangunan / Sarana',
  'Kegiatan Keagamaan',
  'Wisuda / Perpisahan',
  'Lainnya',
] as const;

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function parseNumber(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return raw;
  }
  const cleaned = String(raw ?? '')
    .replace(/rp/gi, '')
    .replace(/[^\d-]/g, '');
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Normalizes dates coming from Google Sheets (handles YYYY-MM-DD, DD/MM/YYYY,
 * YYYY/MM/DD, and Google Sheets numeric serial dates like 46385).
 */
export function normalizeSheetDate(raw: string | number | undefined | null): string {
  if (raw === undefined || raw === null) return '';
  const str = String(raw).trim();
  if (!str) return '';

  // Already YYYY-MM-DD (or ISO timestamp)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // YYYY/MM/DD
  const ymdSlash = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(str);
  if (ymdSlash) {
    const [, y, m, d] = ymdSlash;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Google Sheets / Excel serial date number (epoch 1899-12-30 UTC)
  if (/^\d{4,6}(\.\d+)?$/.test(str)) {
    const serial = Number.parseFloat(str);
    if (serial > 20000 && serial < 90000) {
      const epochMs = Date.UTC(1899, 11, 30);
      const dateMs = epochMs + Math.round(serial) * 86_400_000;
      const dt = new Date(dateMs);
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  return str;
}

export function formatDateIndo(dateStr: string): string {
  const normalized = normalizeSheetDate(dateStr);
  if (!normalized) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(normalized);
  if (!match) return normalized;
  const [, year, month, day] = match;
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const mIdx = Number.parseInt(month, 10) - 1;
  return `${Number.parseInt(day, 10)} ${monthNames[mIdx] ?? month} ${year}`;
}

export function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentMonthNameIndo(): string {
  const names = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return names[new Date().getMonth()] ?? 'Januari';
}

export function getDefaultAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return month >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

export function generateTxId(prefix: 'BYR' | 'SPP' | 'KEG' | 'ACT'): string {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${datePart}-${rand}`;
}

export function getReceiptGroupId(idTransaksi: string, fallback: string): string {
  const trimmed = (idTransaksi || '').trim();
  if (!trimmed) return fallback;
  const match = /^((?:BYR|SPP|KEG)-\d{8}-\d{4})(?:-[A-Za-z0-9]+)?$/.exec(trimmed);
  return match?.[1] ?? trimmed;
}

/**
 * Groups ALL SPP and Activity payments made by the same student (`nis`)
 * on the same input date (`tanggalBayar`) into ONE unified receipt with summed total.
 */
export function groupPaymentsIntoReceipts(
  sppPayments: SppPaymentRecord[],
  activityPayments: ActivityPaymentRecord[]
): GroupedTransaction[] {
  const map = new Map<string, GroupedTransaction>();

  const makeKey = (tanggal: string, nis: string, fallbackId: string) => {
    const cleanDate = normalizeSheetDate(tanggal);
    const cleanNis = (nis || '').trim().toLowerCase();
    if (cleanDate && cleanNis) return `${cleanDate}__${cleanNis}`;
    return getReceiptGroupId(fallbackId, `ROW-${fallbackId}`);
  };

  for (const p of sppPayments) {
    const normDate = normalizeSheetDate(p.tanggalBayar);
    const key = makeKey(normDate, p.nis, p.idTransaksi);
    const baseId = getReceiptGroupId(p.idTransaksi, `KWT-${normDate.replace(/-/g, '')}-${p.nis}`);
    const existing = map.get(key);
    const item = {
      kategori: 'SPP' as const,
      label: `SPP ${p.bulan} (${p.tahunAjaran})`,
      nominal: p.nominal,
    };
    if (existing) {
      existing.items.push(item);
      existing.sppRows.push({ ...p, tanggalBayar: normDate });
      existing.total += p.nominal;
      if (existing.activityRows.length > 0) existing.jenis = 'Gabungan';
      if (!existing.catatan && p.catatan) existing.catatan = p.catatan;
    } else {
      map.set(key, {
        groupId: baseId,
        jenis: 'SPP',
        tanggalBayar: normDate,
        nis: p.nis,
        namaSiswa: p.namaSiswa,
        kelas: p.kelas,
        metode: p.metode,
        petugas: p.petugas,
        catatan: p.catatan,
        total: p.nominal,
        items: [item],
        sppRows: [{ ...p, tanggalBayar: normDate }],
        activityRows: [],
      });
    }
  }

  for (const p of activityPayments) {
    const normDate = normalizeSheetDate(p.tanggalBayar);
    const key = makeKey(normDate, p.nis, p.idTransaksi);
    const baseId = getReceiptGroupId(p.idTransaksi, `KWT-${normDate.replace(/-/g, '')}-${p.nis}`);
    const existing = map.get(key);
    const item = {
      kategori: 'Kegiatan' as const,
      label: p.namaKegiatan || 'Uang Kegiatan',
      nominal: p.nominal,
    };
    if (existing) {
      existing.items.push(item);
      existing.activityRows.push({ ...p, tanggalBayar: normDate });
      existing.total += p.nominal;
      if (existing.sppRows.length > 0) existing.jenis = 'Gabungan';
      if (!existing.catatan && p.catatan) existing.catatan = p.catatan;
      if (existing.metode !== p.metode) {
        // keep first method label cleanly
      }
    } else {
      map.set(key, {
        groupId: baseId,
        jenis: 'Kegiatan',
        tanggalBayar: normDate,
        nis: p.nis,
        namaSiswa: p.namaSiswa,
        kelas: p.kelas,
        metode: p.metode,
        petugas: p.petugas,
        catatan: p.catatan,
        total: p.nominal,
        items: [item],
        sppRows: [],
        activityRows: [{ ...p, tanggalBayar: normDate }],
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const cmp = (b.tanggalBayar || '').localeCompare(a.tanggalBayar || '');
    if (cmp !== 0) return cmp;
    return b.groupId.localeCompare(a.groupId);
  });
}

export function groupedTxToReceipt(tx: GroupedTransaction): ReceiptData {
  return {
    jenis: tx.jenis,
    idTransaksi: tx.groupId,
    tanggalBayar: tx.tanggalBayar,
    nis: tx.nis,
    namaSiswa: tx.namaSiswa,
    kelas: tx.kelas,
    metode: tx.metode,
    petugas: tx.petugas,
    catatan: tx.catatan,
    items: tx.items,
    total: tx.total,
  };
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(trimmed);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function terbilang(n: number): string {
  const angka = Math.floor(Math.abs(n));
  if (angka === 0) return 'nol rupiah';
  const satuan = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];

  const convert = (num: number): string => {
    if (num < 12) return satuan[num];
    if (num < 20) return `${convert(num - 10)} belas`;
    if (num < 100)
      return `${convert(Math.floor(num / 10))} puluh${num % 10 ? ` ${convert(num % 10)}` : ''}`;
    if (num < 200) return `seratus${num - 100 ? ` ${convert(num - 100)}` : ''}`;
    if (num < 1000)
      return `${convert(Math.floor(num / 100))} ratus${num % 100 ? ` ${convert(num % 100)}` : ''}`;
    if (num < 2000) return `seribu${num - 1000 ? ` ${convert(num - 1000)}` : ''}`;
    if (num < 1_000_000)
      return `${convert(Math.floor(num / 1000))} ribu${num % 1000 ? ` ${convert(num % 1000)}` : ''}`;
    if (num < 1_000_000_000)
      return `${convert(Math.floor(num / 1_000_000))} juta${
        num % 1_000_000 ? ` ${convert(num % 1_000_000)}` : ''
      }`;
    if (num < 1_000_000_000_000)
      return `${convert(Math.floor(num / 1_000_000_000))} miliar${
        num % 1_000_000_000 ? ` ${convert(num % 1_000_000_000)}` : ''
      }`;
    return `${convert(Math.floor(num / 1_000_000_000_000))} triliun${
      num % 1_000_000_000_000 ? ` ${convert(num % 1_000_000_000_000)}` : ''
    }`;
  };

  const result = convert(angka).replace(/\s+/g, ' ').trim();
  return `${result.charAt(0).toUpperCase()}${result.slice(1)} rupiah`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (value: string | number) => {
    const str = String(value ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
      '\r\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a compact PDF receipt (88mm width, dynamic height) and downloads it directly.
 */
export async function downloadReceiptPdf(
  receipt: ReceiptData,
  settings: SchoolSettings,
  logoSrc?: string | null
): Promise<void> {
  const pageWidth = 88; // compact receipt mm (fits neatly on thermal / pocket print / PDF)
  const margin = 6;
  const contentWidth = pageWidth - margin * 2;
  const estimatedHeight = Math.max(128, 108 + receipt.items.length * 6.5);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageWidth, estimatedHeight],
  });

  let y = 7;

  // Optional custom uploaded logo (only embed data URLs to avoid CORS taint)
  if (logoSrc && logoSrc.startsWith('data:image/')) {
    try {
      const format = logoSrc.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, format, (pageWidth - 13) / 2, y, 13, 13);
      y += 15.5;
    } catch {
      // skip if image format unsupported
    }
  }

  // School Header
  doc.setTextColor(15, 41, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const schoolLines = doc.splitTextToSize(settings.namaSekolah || 'Sekolah', contentWidth);
  doc.text(schoolLines, pageWidth / 2, y, { align: 'center' });
  y += schoolLines.length * 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  if (settings.alamatSekolah) {
    const addrLines = doc.splitTextToSize(settings.alamatSekolah, contentWidth);
    doc.text(addrLines, pageWidth / 2, y, { align: 'center' });
    y += addrLines.length * 3.1;
  }
  if (settings.teleponSekolah) {
    doc.text(`Telp: ${settings.teleponSekolah}`, pageWidth / 2, y, { align: 'center' });
    y += 3.2;
  }

  y += 1.5;
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4;

  // Receipt title & metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(29, 78, 216);
  const rTitle =
    receipt.jenis === 'Gabungan'
      ? 'KUITANSI SPP & KEGIATAN'
      : receipt.jenis === 'SPP'
        ? 'KUITANSI PEMBAYARAN SPP'
        : 'KUITANSI UANG KEGIATAN';
  doc.text(rTitle, pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(30, 41, 59);
  const metaRow = (label: string, val: string) => {
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin, y);
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - margin, y, { align: 'right' });
    y += 3.6;
  };
  metaRow('No. Kuitansi', receipt.idTransaksi);
  metaRow('Tanggal', formatDateIndo(receipt.tanggalBayar));
  metaRow('Nama Siswa', receipt.namaSiswa);
  metaRow('NIS / Kelas', `${receipt.nis || '-'} · ${receipt.kelas || '-'}`);
  metaRow('Metode / TA', `${receipt.metode} · ${settings.tahunAjaran}`);

  y += 1;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineDashPattern([], 0);
  y += 4;

  // Items header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(30, 58, 138);
  doc.text('Rincian', margin, y);
  doc.text('Nominal', pageWidth - margin, y, { align: 'right' });
  y += 3.8;

  // Items rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  receipt.items.forEach((item) => {
    const labelText = doc.splitTextToSize(item.label, contentWidth - 24);
    doc.setTextColor(15, 23, 42);
    doc.text(labelText, margin, y);
    doc.text(formatRupiah(item.nominal), pageWidth - margin, y, { align: 'right' });
    y += Math.max(4.2, labelText.length * 3.5);
  });

  // Subtotals if combined
  const sppSubtotal = receipt.items
    .filter((i) => i.kategori === 'SPP')
    .reduce((s, i) => s + i.nominal, 0);
  const actSubtotal = receipt.items
    .filter((i) => i.kategori === 'Kegiatan')
    .reduce((s, i) => s + i.nominal, 0);

  y += 1;
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineDashPattern([], 0);
  y += 3.8;

  if (sppSubtotal > 0 && actSubtotal > 0) {
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text('Subtotal SPP', margin, y);
    doc.text(formatRupiah(sppSubtotal), pageWidth - margin, y, { align: 'right' });
    y += 3.4;
    doc.text('Subtotal Kegiatan', margin, y);
    doc.text(formatRupiah(actSubtotal), pageWidth - margin, y, { align: 'right' });
    y += 3.8;
  }

  // Grand total
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(29, 78, 216);
  doc.text('TOTAL', margin, y);
  doc.text(formatRupiah(receipt.total), pageWidth - margin, y, { align: 'right' });
  y += 4.5;

  // Terbilang
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  const terbLines = doc.splitTextToSize(`Terbilang: ${terbilang(receipt.total)}`, contentWidth);
  doc.text(terbLines, margin, y);
  y += terbLines.length * 3.1 + 1;

  if (receipt.catatan) {
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(`Catatan: ${receipt.catatan}`, contentWidth);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 3 + 1;
  }

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Status: LUNAS / TERCATAT', margin, y);
  doc.text(formatDateIndo(receipt.tanggalBayar), pageWidth - margin, y, { align: 'right' });
  y += 11;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  doc.line(pageWidth - margin - 30, y, pageWidth - margin, y);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.text(
    receipt.petugas || settings.namaBendahara || 'Bendahara',
    pageWidth - margin - 15,
    y,
    { align: 'center' }
  );

  const safeStudent = (receipt.namaSiswa || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
  const safeDate = normalizeSheetDate(receipt.tanggalBayar) || 'kuitansi';
  doc.save(`Kuitansi_${safeStudent}_${safeDate}.pdf`);
}
