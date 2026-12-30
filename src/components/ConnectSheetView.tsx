import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Link2,
  Loader2,
  LogOut,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { SchoolSettings } from '../types';
import {
  extractSpreadsheetId,
  formatRupiah,
  getDefaultAcademicYear,
} from '../utils/format';
import { SchoolLogo } from './SchoolLogo';

interface ConnectSheetViewProps {
  logoSrc?: string | null;
  userName: string;
  userEmail: string;
  onCreateNew: (title: string, settings: SchoolSettings) => Promise<void>;
  onConnectExisting: (spreadsheetId: string) => Promise<void>;
  onLogout: () => void;
  errorMessage: string | null;
  onClearError: () => void;
}

export const ConnectSheetView: React.FC<ConnectSheetViewProps> = ({
  logoSrc,
  userName,
  userEmail,
  onCreateNew,
  onConnectExisting,
  onLogout,
  errorMessage,
  onClearError,
}) => {
  const [mode, setMode] = useState<'create' | 'existing'>('create');
  const [loading, setLoading] = useState(false);

  const [sheetTitle, setSheetTitle] = useState('KasSekolah SMP — SPP & Kegiatan');
  const [namaSekolah, setNamaSekolah] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState(getDefaultAcademicYear());
  const [nominalSpp, setNominalSpp] = useState('250000');
  const [namaBendahara, setNamaBendahara] = useState(userName);

  const [sheetUrl, setSheetUrl] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    if (!namaSekolah.trim()) {
      setLocalError('Mohon isi nama sekolah terlebih dahulu.');
      return;
    }
    const nominal = Number.parseInt(nominalSpp.replace(/[^\d]/g, ''), 10) || 0;
    setLoading(true);
    try {
      await onCreateNew(sheetTitle.trim() || `KasSekolah - ${namaSekolah.trim()}`, {
        namaSekolah: namaSekolah.trim(),
        alamatSekolah: '',
        teleponSekolah: '',
        tahunAjaran: tahunAjaran.trim() || getDefaultAcademicYear(),
        nominalSppDefault: nominal,
        namaBendahara: namaBendahara.trim(),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    const id = extractSpreadsheetId(sheetUrl);
    if (!id) {
      setLocalError(
        'Tautan atau ID Google Sheets tidak valid. Pastikan Anda menyalin URL lengkap dari address bar Google Sheets.'
      );
      return;
    }
    setLoading(true);
    try {
      await onConnectExisting(id);
    } finally {
      setLoading(false);
    }
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen text-[#0F172A]">
      <header className="glass-nav sticky top-0 z-20 border-b">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <SchoolLogo logoSrc={logoSrc} size="sm" />
            <span className="text-lg font-bold tracking-tight text-[#0F2952]">
              KasSekolah
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-[#475569] sm:inline">{userEmail}</span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white/80 px-3 text-xs font-medium text-[#1E293B] transition-colors hover:bg-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="mb-8 flex items-center gap-4">
          <SchoolLogo logoSrc={logoSrc} size="lg" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Hubungkan Google Spreadsheet
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Buat buku kas spreadsheet baru otomatis atau hubungkan file Google
              Sheets sekolah yang sudah ada.
            </p>
          </div>
        </div>

        <div className="glass-panel mb-6 inline-flex rounded-xl p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setLocalError(null);
              onClearError();
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              mode === 'create'
                ? 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Buat Spreadsheet Baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('existing');
              setLocalError(null);
              onClearError();
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              mode === 'existing'
                ? 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Link2 className="h-4 w-4" />
            <span>Pakai Spreadsheet yang Ada</span>
          </button>
        </div>

        {displayError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800">
            {displayError}
          </div>
        )}

        <div className="glass-panel rounded-2xl p-6 sm:p-8">
          {mode === 'create' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Nama Sekolah SMP
                  </label>
                  <input
                    type="text"
                    required
                    value={namaSekolah}
                    onChange={(e) => setNamaSekolah(e.target.value)}
                    placeholder="Contoh: SMP Negeri 1 Harapan"
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Tahun Ajaran Aktif
                  </label>
                  <input
                    type="text"
                    value={tahunAjaran}
                    onChange={(e) => setTahunAjaran(e.target.value)}
                    placeholder="2026/2027"
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 font-mono text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Tarif SPP Default / Bulan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={nominalSpp}
                    onChange={(e) => setNominalSpp(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 font-mono text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                  <span className="mt-1 block text-xs text-[#64748B] tabular-nums">
                    {formatRupiah(Number.parseInt(nominalSpp || '0', 10) || 0)} per siswa
                  </span>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Nama Bendahara / Petugas
                  </label>
                  <input
                    type="text"
                    value={namaBendahara}
                    onChange={(e) => setNamaBendahara(e.target.value)}
                    placeholder="Nama petugas di kuitansi"
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Judul File Google Sheets
                  </label>
                  <input
                    type="text"
                    value={sheetTitle}
                    onChange={(e) => setSheetTitle(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                  />
                </div>
              </div>

              <div className="glass-subtle rounded-xl p-4">
                <p className="text-xs font-medium text-[#1E293B]">
                  Sheet yang akan dibuat otomatis:
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#334155]">
                  {[
                    'Data_Siswa',
                    'Pembayaran_SPP',
                    'Jenis_Kegiatan',
                    'Pembayaran_Kegiatan',
                    'Pengaturan',
                  ].map((tab) => (
                    <span
                      key={tab}
                      className="inline-flex items-center gap-1 font-mono"
                    >
                      <CheckCircle2 className="h-3 w-3 text-[#1D4ED8]" />
                      {tab}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  <span>Buat &amp; Hubungkan Spreadsheet</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConnectSubmit} className="space-y-5">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Tautan atau ID Google Spreadsheet
                </label>
                <input
                  type="text"
                  required
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMd.../edit"
                  className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3.5 font-mono text-sm outline-none transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
                <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                  Pastikan akun Google yang sedang login ({userEmail}) memiliki izin{' '}
                  <strong>Editor</strong> pada spreadsheet tersebut. Jika sheet wajib
                  belum ada, aplikasi akan meminta konfirmasi Anda untuk menambahkannya.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  <span>Hubungkan Spreadsheet</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
