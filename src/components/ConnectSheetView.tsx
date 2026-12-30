import React, { useState } from 'react';
import { FileSpreadsheet, Plus, Link2, LogOut, AlertCircle, Loader2 } from 'lucide-react';
import { SchoolSettings } from '../types';
import { extractSpreadsheetId, getDefaultAcademicYear } from '../utils/format';
import { SchoolLogo } from './SchoolLogo';

interface ConnectSheetViewProps {
  logoSrc?: string | null;
  userName: string;
  userEmail: string;
  onCreateNew: (title: string, settings: SchoolSettings) => Promise<void>;
  onConnectExisting: (spreadsheetId: string) => Promise<void>;
  onLogout: () => void;
  errorMessage?: string | null;
  onClearError?: () => void;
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
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [sheetTitle, setSheetTitle] = useState('Buku Kas SPP & Kegiatan SMP');
  const [namaSekolah, setNamaSekolah] = useState('SMP Anda');
  const [tahunAjaran, setTahunAjaran] = useState(getDefaultAcademicYear());
  const [nominalSpp, setNominalSpp] = useState('250000');
  const [namaBendahara, setNamaBendahara] = useState(userName || '');
  const [sheetUrl, setSheetUrl] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError?.();
    if (!sheetTitle.trim() || !namaSekolah.trim()) {
      setLocalError('Judul spreadsheet dan nama sekolah wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateNew(sheetTitle.trim(), {
        namaSekolah: namaSekolah.trim(),
        alamatSekolah: '',
        teleponSekolah: '',
        tahunAjaran: tahunAjaran.trim() || getDefaultAcademicYear(),
        nominalSppDefault: Number.parseInt(nominalSpp || '0', 10) || 250000,
        namaBendahara: namaBendahara.trim(),
        logoUrl: '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError?.();
    const id = extractSpreadsheetId(sheetUrl);
    if (!id) {
      setLocalError(
        'Tautan atau ID Google Sheets tidak valid. Pastikan Anda menyalin URL lengkap dari address bar Google Sheets.'
      );
      return;
    }
    setSubmitting(true);
    try {
      await onConnectExisting(id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center">
      <div className="glass-panel-strong mx-auto w-full max-w-2xl rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-5">
          <div className="flex items-center gap-3">
            <SchoolLogo logoSrc={logoSrc} schoolName={namaSekolah} size="md" />
            <div>
              <h1 className="text-lg font-bold text-[#0F2952]">
                Hubungkan Google Spreadsheet
              </h1>
              <p className="text-xs text-[#64748B]">Masuk sebagai {userEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/80 px-3 text-xs font-medium text-[#334155] hover:bg-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Ganti Akun</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-blue-50/80 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('new');
              setLocalError(null);
            }}
            className={`flex h-10 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all sm:text-sm ${
              mode === 'new'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#0F2952]'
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
            }}
            className={`flex h-10 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all sm:text-sm ${
              mode === 'existing'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#0F2952]'
            }`}
          >
            <Link2 className="h-4 w-4" />
            <span>Pakai Spreadsheet yang Ada</span>
          </button>
        </div>

        {(localError || errorMessage) && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{localError || errorMessage}</span>
          </div>
        )}

        {mode === 'new' ? (
          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                Judul File Google Sheets
              </label>
              <input
                type="text"
                required
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Nama Sekolah
                </label>
                <input
                  type="text"
                  required
                  value={namaSekolah}
                  onChange={(e) => setNamaSekolah(e.target.value)}
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Tahun Ajaran
                </label>
                <input
                  type="text"
                  required
                  value={tahunAjaran}
                  onChange={(e) => setTahunAjaran(e.target.value)}
                  placeholder="2026/2027"
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Tarif SPP Default / Bulan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={nominalSpp}
                  onChange={(e) => setNominalSpp(e.target.value)}
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Nama Bendahara / Petugas
                </label>
                <input
                  type="text"
                  value={namaBendahara}
                  onChange={(e) => setNamaBendahara(e.target.value)}
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white shadow-sm hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              <span>Buat &amp; Hubungkan Spreadsheet</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleConnect} className="mt-5 space-y-4">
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
                className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-xs outline-none focus:border-[#1D4ED8]"
              />
              <p className="mt-1.5 text-xs text-[#64748B]">
                Pastikan akun Google Anda memiliki akses <strong>Editor</strong> pada
                spreadsheet tersebut. Jika sheet wajib belum tersedia, aplikasi akan
                menawarkan untuk menambahkannya otomatis.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white shadow-sm hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              <span>Hubungkan Spreadsheet</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
