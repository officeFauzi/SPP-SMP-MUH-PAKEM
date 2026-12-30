import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { ReceiptData, SchoolData } from '../../types';
import {
  downloadCsv,
  formatDateIndo,
  formatRupiah,
  groupPaymentsIntoReceipts,
  groupedTxToReceipt,
} from '../../utils/format';
import { SchoolLogo } from '../SchoolLogo';

interface ReportsViewProps {
  data: SchoolData;
  logoSrc?: string | null;
  onViewReceipt: (receipt: ReceiptData) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  data,
  logoSrc,
  onViewReceipt,
}) => {
  const [jenisFilter, setJenisFilter] = useState<'Semua' | 'Gabungan' | 'SPP' | 'Kegiatan'>('Semua');
  const [metodeFilter, setMetodeFilter] = useState<string>('Semua');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const groupedReceipts = useMemo(() => {
    const all = groupPaymentsIntoReceipts(data.sppPayments, data.activityPayments);
    return all.filter((tx) => {
      if (jenisFilter !== 'Semua' && tx.jenis !== jenisFilter) return false;
      if (metodeFilter !== 'Semua' && tx.metode !== metodeFilter) return false;
      if (startDate && tx.tanggalBayar < startDate) return false;
      if (endDate && tx.tanggalBayar > endDate) return false;
      return true;
    });
  }, [data.sppPayments, data.activityPayments, jenisFilter, metodeFilter, startDate, endDate]);

  const summary = useMemo(() => {
    let spp = 0;
    let keg = 0;
    const byMetode: Record<string, number> = {
      Tunai: 0,
      'Transfer Bank': 0,
      QRIS: 0,
    };
    groupedReceipts.forEach((tx) => {
      tx.items.forEach((item) => {
        if (item.kategori === 'SPP') spp += item.nominal;
        else keg += item.nominal;
      });
      byMetode[tx.metode] = (byMetode[tx.metode] ?? 0) + tx.total;
    });
    return { spp, keg, total: spp + keg, byMetode };
  }, [groupedReceipts]);

  const handleExportCsv = () => {
    downloadCsv(
      `Laporan_KasSekolah_${startDate || 'semua'}_${endDate || 'hari_ini'}.csv`,
      [
        'Tanggal',
        'No. Kuitansi',
        'Jenis',
        'NIS',
        'Nama Siswa',
        'Kelas',
        'Rincian Pembayaran',
        'Metode',
        'Total Nominal',
        'Petugas',
        'Catatan',
      ],
      groupedReceipts.map((t) => [
        t.tanggalBayar,
        t.groupId,
        t.jenis,
        t.nis,
        t.namaSiswa,
        t.kelas,
        t.items.map((i) => `${i.label} (${i.nominal})`).join(' | '),
        t.metode,
        t.total,
        t.petugas,
        t.catatan,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel no-print flex flex-wrap items-end justify-between gap-4 rounded-2xl p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Jenis</label>
            <select
              value={jenisFilter}
              onChange={(e) =>
                setJenisFilter(e.target.value as 'Semua' | 'Gabungan' | 'SPP' | 'Kegiatan')
              }
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            >
              <option value="Semua">Semua Jenis</option>
              <option value="Gabungan">Gabungan (SPP + Kegiatan)</option>
              <option value="SPP">SPP Bulanan</option>
              <option value="Kegiatan">Uang Kegiatan</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Metode</label>
            <select
              value={metodeFilter}
              onChange={(e) => setMetodeFilter(e.target.value)}
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            >
              <option value="Semua">Semua Metode</option>
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Dari Tanggal</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 font-mono text-xs outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Sampai Tanggal</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 font-mono text-xs outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-white/85 px-3.5 text-sm font-medium text-[#1E3A8A] hover:bg-white"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={groupedReceipts.length === 0}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-sm hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Unduh CSV</span>
          </button>
        </div>
      </div>

      <div className="print-area space-y-5">
        <div className="hidden items-center gap-3 border-b-2 border-[#1E40AF] pb-3 print:flex">
          <SchoolLogo logoSrc={logoSrc} schoolName={data.settings.namaSekolah} size="md" />
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              {data.settings.namaSekolah}
            </h2>
            <p className="text-xs text-[#475569]">
              Laporan Penerimaan SPP &amp; Uang Kegiatan · TA {data.settings.tahunAjaran}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="glass-blue-card rounded-2xl p-5 text-white">
            <span className="text-xs font-medium text-blue-100">Total Penerimaan</span>
            <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
              {formatRupiah(summary.total)}
            </div>
            <p className="mt-1 text-xs text-blue-100/90 tabular-nums">
              {groupedReceipts.length} kuitansi terfilter
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <span className="text-xs font-medium text-[#475569]">SPP Bulanan</span>
            <div className="mt-1.5 font-mono text-xl font-bold text-[#0F172A] tabular-nums">
              {formatRupiah(summary.spp)}
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Uang Kegiatan:{' '}
              <span className="font-mono font-semibold text-[#0284C7] tabular-nums">
                {formatRupiah(summary.keg)}
              </span>
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <span className="text-xs font-medium text-[#475569]">Rincian per Metode</span>
            <div className="mt-1.5 space-y-1 text-xs text-[#1E293B]">
              <div className="flex justify-between">
                <span>Tunai</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatRupiah(summary.byMetode.Tunai)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Transfer Bank</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatRupiah(summary.byMetode['Transfer Bank'])}
                </span>
              </div>
              <div className="flex justify-between">
                <span>QRIS</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatRupiah(summary.byMetode.QRIS)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel overflow-hidden rounded-2xl">
          {groupedReceipts.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-[#475569]">
              Tidak ada transaksi pada rentang filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-blue-100 bg-blue-50/50 text-xs font-semibold text-[#1E3A8A]">
                    <th className="whitespace-nowrap px-5 py-3">Tanggal</th>
                    <th className="whitespace-nowrap px-4 py-3">No. Kuitansi</th>
                    <th className="whitespace-nowrap px-4 py-3">Siswa</th>
                    <th className="px-4 py-3">Rincian</th>
                    <th className="whitespace-nowrap px-4 py-3">Metode</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
                    <th className="no-print whitespace-nowrap px-5 py-3 text-right">
                      Kuitansi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100/60">
                  {groupedReceipts.map((t) => (
                    <tr key={t.groupId} className="hover:bg-blue-50/40">
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs text-[#475569] tabular-nums">
                        {formatDateIndo(t.tanggalBayar)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-[#0F2952] tabular-nums">
                        {t.groupId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="font-semibold text-[#0F172A]">{t.namaSiswa}</div>
                        <div className="text-xs text-[#64748B]">
                          {t.nis} · {t.kelas}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-2.5 text-xs text-[#334155]">
                        {t.items.map((i) => i.label).join(', ')}
                        <span className="ml-1.5 text-[#1D4ED8] font-medium">
                          · {t.jenis}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#475569]">
                        {t.metode}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-[#1D4ED8] tabular-nums">
                        {formatRupiah(t.total)}
                      </td>
                      <td className="no-print whitespace-nowrap px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onViewReceipt(groupedTxToReceipt(t))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-white/85 px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Cetak</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
