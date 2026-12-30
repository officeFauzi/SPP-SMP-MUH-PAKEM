import React, { useMemo } from 'react';
import {
  ArrowRight,
  Printer,
  Plus,
  Users,
  CalendarCheck,
  Wallet,
  ClipboardList,
} from 'lucide-react';
import { NavTab, ReceiptData, SchoolData } from '../../types';
import {
  ACADEMIC_MONTHS,
  SHORT_MONTHS,
  formatDateIndo,
  formatRupiah,
  getCurrentMonthNameIndo,
  groupPaymentsIntoReceipts,
  groupedTxToReceipt,
} from '../../utils/format';

interface DashboardViewProps {
  data: SchoolData;
  onNavigate: (tab: NavTab) => void;
  onOpenKasir: (subTab?: 'kasir' | 'matriks' | 'kegiatan' | 'riwayat') => void;
  onViewReceipt: (receipt: ReceiptData) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
  onOpenKasir,
  onViewReceipt,
}) => {
  const activeStudents = useMemo(
    () => data.students.filter((s) => s.status === 'Aktif'),
    [data.students]
  );

  const currentMonth = getCurrentMonthNameIndo();
  const tahunAjaran = data.settings.tahunAjaran;

  const sppThisYear = useMemo(
    () =>
      data.sppPayments.filter(
        (p) => !p.tahunAjaran || p.tahunAjaran === tahunAjaran
      ),
    [data.sppPayments, tahunAjaran]
  );

  const totalSpp = useMemo(
    () => sppThisYear.reduce((sum, p) => sum + p.nominal, 0),
    [sppThisYear]
  );
  const totalActivity = useMemo(
    () => data.activityPayments.reduce((sum, p) => sum + p.nominal, 0),
    [data.activityPayments]
  );
  const totalKas = totalSpp + totalActivity;

  const sppCurrentMonth = useMemo(() => {
    const matches = sppThisYear.filter((p) => p.bulan === currentMonth);
    const paidNis = new Set(matches.map((m) => m.nis));
    return {
      total: matches.reduce((s, p) => s + p.nominal, 0),
      count: paidNis.size,
    };
  }, [sppThisYear, currentMonth]);

  const monthlyStats = useMemo(() => {
    return ACADEMIC_MONTHS.map((month) => {
      const rows = sppThisYear.filter((p) => p.bulan === month);
      return {
        month,
        short: SHORT_MONTHS[month] ?? month.slice(0, 3),
        total: rows.reduce((sum, r) => sum + r.nominal, 0),
        count: new Set(rows.map((r) => r.nis)).size,
      };
    });
  }, [sppThisYear]);

  const maxMonthly = Math.max(
    ...monthlyStats.map((m) => m.total),
    data.settings.nominalSppDefault || 100000
  );

  const recentReceipts = useMemo(
    () => groupPaymentsIntoReceipts(data.sppPayments, data.activityPayments).slice(0, 8),
    [data.sppPayments, data.activityPayments]
  );

  const isBrandNew =
    data.students.length === 0 &&
    data.sppPayments.length === 0 &&
    data.activities.length === 0;

  return (
    <div className="space-y-6">
      {isBrandNew && (
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="text-base font-semibold text-[#0F2952]">
                Spreadsheet sekolah Anda siap digunakan
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Mulai dengan menambahkan data siswa (satuan atau impor dari Excel)
                serta membuat jenis uang kegiatan sekolah.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('siswa')}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Data Siswa</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenKasir('kegiatan')}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-blue-200 bg-white/80 px-4 text-sm font-medium text-[#1E3A8A] transition-colors hover:bg-white"
              >
                <span>Buat Jenis Kegiatan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive 4-column glass KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('laporan')}
          className="glass-blue-card group rounded-2xl p-5 text-left text-white transition-transform duration-200 hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-blue-100">
            <span>Total Kas Masuk</span>
            <Wallet className="h-4 w-4 text-sky-200" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-nums">
            {formatRupiah(totalKas)}
          </div>
          <p className="mt-1 text-xs text-blue-100/90">
            TA {tahunAjaran} · SPP &amp; Kegiatan
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenKasir('matriks')}
          className="glass-panel glass-interactive rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>SPP {currentMonth}</span>
            <CalendarCheck className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {formatRupiah(sppCurrentMonth.total)}
          </div>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {sppCurrentMonth.count} dari {activeStudents.length} siswa lunas
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenKasir('kegiatan')}
          className="glass-panel glass-interactive rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Uang Kegiatan</span>
            <ClipboardList className="h-4 w-4 text-[#0284C7]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {formatRupiah(totalActivity)}
          </div>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {data.activities.length} jenis · {data.activityPayments.length} bayar
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('siswa')}
          className="glass-panel glass-interactive rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Siswa Aktif</span>
            <Users className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {activeStudents.length}
          </div>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            Total terdaftar {data.students.length} siswa
          </p>
        </button>
      </div>

      {/* Main Split: Chart + Quick Cashier */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="glass-panel rounded-2xl p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F2952]">
                Rekap Penerimaan SPP Bulanan
              </h2>
              <p className="text-xs text-[#64748B]">
                Tahun Ajaran {tahunAjaran} · Total {formatRupiah(totalSpp)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenKasir('matriks')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#1D4ED8] hover:underline"
            >
              <span>Buka matriks SPP</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-6 flex h-52 items-end gap-2 sm:gap-3">
            {monthlyStats.map((m) => {
              const heightPct =
                m.total > 0 ? Math.max((m.total / maxMonthly) * 100, 8) : 3;
              const isCurrent = m.month === currentMonth;
              return (
                <div
                  key={m.month}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  title={`${m.month}: ${formatRupiah(m.total)} (${m.count} siswa)`}
                >
                  <div className="mb-1.5 whitespace-nowrap font-mono text-[10px] font-medium text-[#1E3A8A] opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                    {m.total > 0 ? `${Math.round(m.total / 1000)}rb` : '0'}
                  </div>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        m.total === 0
                          ? 'bg-blue-100/80'
                          : isCurrent
                            ? 'bg-gradient-to-t from-[#1E40AF] to-[#38BDF8] shadow-sm'
                            : 'bg-blue-500/45 group-hover:bg-blue-600/80'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`mt-2 text-xs ${
                      isCurrent
                        ? 'font-bold text-[#1D4ED8]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {m.short}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F2952]">
              Loket Pembayaran Terpadu
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Terima pembayaran SPP bulanan dan uang kegiatan sekaligus dalam satu
              transaksi dan cetak satu kuitansi resmi SMP.
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => onOpenKasir('kasir')}
                className="flex h-11 w-full items-center justify-between rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-md shadow-blue-900/15 transition-all hover:-translate-y-0.5 hover:from-[#1E40AF] hover:to-[#0F2952]"
              >
                <span>Buka Kasir Pembayaran</span>
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenKasir('kegiatan')}
                className="flex h-11 w-full items-center justify-between rounded-xl border border-blue-200 bg-white/80 px-4 text-sm font-medium text-[#1E3A8A] transition-colors hover:bg-white"
              >
                <span>Kelola Jenis Kegiatan</span>
                <ArrowRight className="h-4 w-4 text-[#1D4ED8]" />
              </button>
            </div>
          </div>

          <div className="glass-subtle mt-6 rounded-xl p-3.5 text-xs text-[#475569]">
            <div className="flex items-center justify-between py-1">
              <span>Tarif SPP Default</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {formatRupiah(data.settings.nominalSppDefault)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span>Total Kuitansi Tercatat</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {recentReceipts.length === 8
                  ? groupPaymentsIntoReceipts(data.sppPayments, data.activityPayments).length
                  : recentReceipts.length}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Grouped Receipts */}
      <section className="glass-panel overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-blue-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F2952]">
              Kuitansi Pembayaran Terbaru
            </h2>
            <p className="text-xs text-[#64748B]">
              Transaksi SPP &amp; kegiatan gabungan ditampilkan dalam satu baris
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenKasir('riwayat')}
            className="whitespace-nowrap text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            Lihat semua riwayat
          </button>
        </div>

        {recentReceipts.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#1E293B]">
              Belum ada riwayat transaksi
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Catat pembayaran SPP atau uang kegiatan pertama Anda di Kasir Pembayaran.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-blue-100 bg-blue-50/40 text-xs font-semibold text-[#1E3A8A]">
                  <th className="whitespace-nowrap px-6 py-3">Tanggal</th>
                  <th className="whitespace-nowrap px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Rincian</th>
                  <th className="whitespace-nowrap px-4 py-3">Jenis</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
                  <th className="whitespace-nowrap px-6 py-3 text-right">Kuitansi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100/60">
                {recentReceipts.map((tx) => (
                  <tr
                    key={tx.groupId}
                    className="transition-colors hover:bg-blue-50/40"
                  >
                    <td className="whitespace-nowrap px-6 py-3 font-mono text-xs text-[#475569] tabular-nums">
                      {formatDateIndo(tx.tanggalBayar)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">
                        {tx.namaSiswa}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {tx.nis} · {tx.kelas}
                      </div>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-[#334155]">
                      {tx.items.map((i) => i.label).join(', ')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          tx.jenis === 'Gabungan'
                            ? 'text-[#1D4ED8]'
                            : tx.jenis === 'SPP'
                              ? 'text-[#0F2952]'
                              : 'text-[#0369A1]'
                        }
                      >
                        {tx.jenis}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-[#1D4ED8] tabular-nums">
                      {formatRupiah(tx.total)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(groupedTxToReceipt(tx))}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-white/85 px-2.5 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-blue-50"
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
      </section>
    </div>
  );
};
