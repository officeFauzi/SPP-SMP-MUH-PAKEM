import React, { useState } from 'react';
import { Printer, X, CheckCircle2, FileDown, Loader2 } from 'lucide-react';
import { ReceiptData, SchoolSettings } from '../types';
import {
  downloadReceiptPdf,
  formatDateIndo,
  formatRupiah,
  terbilang,
} from '../utils/format';
import { SchoolLogo } from './SchoolLogo';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  settings: SchoolSettings;
  logoSrc?: string | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  settings,
  logoSrc,
  onClose,
}) => {
  const [savingPdf, setSavingPdf] = useState(false);

  if (!receipt) return null;

  const sppItems = receipt.items.filter((i) => i.kategori === 'SPP');
  const activityItems = receipt.items.filter((i) => i.kategori === 'Kegiatan');
  const sppSubtotal = sppItems.reduce((s, i) => s + i.nominal, 0);
  const activitySubtotal = activityItems.reduce((s, i) => s + i.nominal, 0);

  const handlePrint = () => {
    window.print();
  };

  const handleSavePdf = async () => {
    setSavingPdf(true);
    try {
      await downloadReceiptPdf(receipt, settings, logoSrc);
    } finally {
      setSavingPdf(false);
    }
  };

  const titleLabel =
    receipt.jenis === 'Gabungan'
      ? 'KUITANSI SPP & KEGIATAN'
      : receipt.jenis === 'SPP'
        ? 'KUITANSI PEMBAYARAN SPP'
        : 'KUITANSI UANG KEGIATAN';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2952]/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="receipt-print-compact max-h-[94vh] w-full max-w-[380px] overflow-y-auto rounded-2xl border border-white/85 bg-white shadow-2xl">
        {/* Top Modal Controls (hidden on print) */}
        <div className="no-print flex items-center justify-between border-b border-blue-100 bg-blue-50/70 px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2952]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Pratinjau Kuitansi Kecil</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#475569] transition-colors hover:bg-white hover:text-[#0F172A]"
            aria-label="Tutup kuitansi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Printable Receipt Body */}
        <div className="px-5 py-5 text-[#0F172A]">
          {/* Header with user's custom logo */}
          <div className="flex flex-col items-center border-b-2 border-[#1E40AF] pb-3.5 text-center">
            <SchoolLogo
              logoSrc={logoSrc}
              schoolName={settings.namaSekolah}
              size="lg"
            />
            <h2 className="mt-2 text-sm font-bold leading-snug text-[#0F2952]">
              {settings.namaSekolah || 'Sekolah'}
            </h2>
            {settings.alamatSekolah && (
              <p className="mt-0.5 text-[10px] leading-tight text-[#475569]">
                {settings.alamatSekolah}
              </p>
            )}
            {settings.teleponSekolah && (
              <p className="text-[10px] text-[#475569]">
                Telp. {settings.teleponSekolah}
              </p>
            )}
          </div>

          {/* Receipt Heading */}
          <div className="mt-3 text-center">
            <div className="text-[11px] font-bold tracking-wide text-[#1D4ED8]">
              {titleLabel}
            </div>
          </div>

          {/* Student & Transaction Metadata */}
          <div className="mt-3 space-y-1 border-b border-dashed border-slate-300 pb-3 text-[11px]">
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">No. Kuitansi</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {receipt.idTransaksi}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">Tanggal</span>
              <span className="font-mono text-[#0F172A] tabular-nums">
                {formatDateIndo(receipt.tanggalBayar)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">Nama Siswa</span>
              <span className="text-right font-semibold text-[#0F172A]">
                {receipt.namaSiswa}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">NIS / Kelas</span>
              <span className="text-right font-mono text-[#0F172A] tabular-nums">
                {receipt.nis || '-'} · {receipt.kelas || '-'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#64748B]">Metode / TA</span>
              <span className="text-right text-[#0F172A]">
                {receipt.metode} · {settings.tahunAjaran}
              </span>
            </div>
          </div>

          {/* Combined Items */}
          <div className="mt-3 border-b border-dashed border-slate-300 pb-3">
            <div className="mb-1.5 flex justify-between text-[10px] font-semibold uppercase tracking-wide text-[#1E3A8A]">
              <span>Rincian Pembayaran</span>
              <span>Nominal</span>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {receipt.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[#0F172A]">{item.label}</span>
                    {sppItems.length > 0 && activityItems.length > 0 && (
                      <span className="ml-1 text-[10px] text-[#64748B]">
                        ({item.kategori})
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[#0F172A] tabular-nums">
                    {formatRupiah(item.nominal)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Subtotals & Grand Total */}
          <div className="mt-3 space-y-1 text-[11px]">
            {sppItems.length > 0 && activityItems.length > 0 && (
              <>
                <div className="flex justify-between text-[#475569] tabular-nums">
                  <span>Subtotal SPP</span>
                  <span className="font-mono">{formatRupiah(sppSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[#475569] tabular-nums">
                  <span>Subtotal Kegiatan</span>
                  <span className="font-mono">
                    {formatRupiah(activitySubtotal)}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-xs font-bold text-[#0F2952]">TOTAL</span>
              <span className="font-mono text-lg font-bold text-[#1D4ED8] tabular-nums">
                {formatRupiah(receipt.total)}
              </span>
            </div>
            <p className="pt-0.5 text-[10px] italic leading-snug text-[#475569]">
              Terbilang: {terbilang(receipt.total)}
            </p>
            {receipt.catatan && (
              <p className="pt-0.5 text-[10px] text-[#475569]">
                Catatan: {receipt.catatan}
              </p>
            )}
          </div>

          {/* Signature Footer */}
          <div className="mt-5 flex items-end justify-between gap-4 border-t border-slate-200 pt-3 text-[10px] text-[#475569]">
            <div>
              <p className="font-bold text-[#0F2952]">LUNAS / TERCATAT</p>
              <p className="mt-0.5 text-[9px] text-[#64748B]">
                Bukti sah pembayaran sekolah
              </p>
            </div>
            <div className="min-w-[110px] text-center">
              <p>{formatDateIndo(receipt.tanggalBayar)}</p>
              <p className="mt-9 border-t border-slate-300 pt-1 font-semibold text-[#0F172A]">
                {receipt.petugas || settings.namaBendahara || 'Bendahara'}
              </p>
            </div>
          </div>
        </div>

        {/* Actions (hidden on print) */}
        <div className="no-print flex items-center justify-end gap-2 border-t border-blue-100 bg-blue-50/50 px-4 py-3">
          <button
            type="button"
            onClick={handleSavePdf}
            disabled={savingPdf}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-white px-3 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-blue-50 disabled:opacity-60"
          >
            {savingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>Simpan PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-3 text-xs font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Kecil</span>
          </button>
        </div>
      </div>
    </div>
  );
};
