import React, { useEffect, useRef, useState } from 'react';
import {
  Save,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  FileSpreadsheet,
  Upload,
  Trash2,
  Download,
} from 'lucide-react';
import { SchoolSettings, SpreadsheetInfo } from '../../types';
import { SchoolLogo } from '../SchoolLogo';

interface SettingsViewProps {
  settings: SchoolSettings;
  spreadsheet: SpreadsheetInfo;
  connectionMode: 'oauth' | 'apps_script' | 'gas_direct';
  appsScriptUrl?: string | null;
  userEmail: string;
  logoSrc: string | null;
  onUpdateLocalLogo: (dataUrl: string | null) => void;
  onSaveSettings: (next: SchoolSettings) => void;
  onRefresh: () => void;
  onChangeSpreadsheet: () => void;
  onDownloadBackup: () => void;
  onExportStudentsCsv: () => void;
  onExportTransactionsCsv: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  spreadsheet,
  connectionMode,
  appsScriptUrl,
  userEmail,
  logoSrc,
  onUpdateLocalLogo,
  onSaveSettings,
  onRefresh,
  onChangeSpreadsheet,
  onDownloadBackup,
  onExportStudentsCsv,
  onExportTransactionsCsv,
  onLogout,
}) => {
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...form,
      namaSekolah: form.namaSekolah.trim() || 'SMP Anda',
      alamatSekolah: form.alamatSekolah.trim(),
      teleponSekolah: form.teleponSekolah.trim(),
      tahunAjaran: form.tahunAjaran.trim(),
      namaBendahara: form.namaBendahara.trim(),
      nominalSppDefault: Number(form.nominalSppDefault) || 0,
      logoUrl: form.logoUrl?.trim() || '',
    });
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLogoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('Pilih file gambar (PNG, JPG, WebP, atau SVG).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setLogoError('Ukuran file maksimal 3 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      // Downscale raster images so they stay crisp & compact in localStorage and jsPDF
      const img = new Image();
      img.onload = () => {
        const maxSide = 280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onUpdateLocalLogo(rawUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/png', 0.92);
        onUpdateLocalLogo(compressed);
      };
      img.onerror = () => {
        onUpdateLocalLogo(rawUrl);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(spreadsheet.url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyShareLink = async () => {
    if (!appsScriptUrl) return;
    try {
      const shareUrl = `${window.location.origin}${window.location.pathname}?script=${encodeURIComponent(
        appsScriptUrl
      )}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const effectivePreviewLogo = logoSrc || form.logoUrl || null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="glass-panel rounded-2xl p-6 lg:col-span-7">
        <h2 className="text-base font-semibold text-[#0F2952]">
          Profil Sekolah &amp; Logo Sendiri
        </h2>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Unggah logo sekolah Anda sendiri agar tampil di navigasi, laporan cetak,
          kuitansi kecil, dan file PDF.
        </p>

        {/* Custom Logo Upload Box */}
        <div className="glass-subtle mt-5 flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center">
          <SchoolLogo
            logoSrc={effectivePreviewLogo}
            schoolName={form.namaSekolah}
            size="xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#0F2952]">Logo Sekolah</p>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Format PNG/JPG/WebP (maks. 3 MB). Disimpan langsung di perangkat ini
              dan ikut terpasang pada kuitansi PDF.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{effectivePreviewLogo ? 'Ganti Logo' : 'Unggah Logo'}</span>
              </button>
              {(logoSrc || form.logoUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateLocalLogo(null);
                    setForm({ ...form, logoUrl: '' });
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Logo</span>
                </button>
              )}
            </div>
            {logoError && (
              <p className="mt-2 text-xs font-medium text-red-700">{logoError}</p>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
              Tautan URL Logo (Opsional, alternatif unggah file)
            </label>
            <input
              type="url"
              value={form.logoUrl ?? ''}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              placeholder="https://contoh-sekolah.sch.id/logo.png"
              className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
              Nama Sekolah
            </label>
            <input
              type="text"
              required
              value={form.namaSekolah}
              onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
              className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
              Alamat Sekolah
            </label>
            <input
              type="text"
              value={form.alamatSekolah}
              onChange={(e) => setForm({ ...form, alamatSekolah: e.target.value })}
              placeholder="Jl. Pendidikan No. 1, Kota"
              className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                Nomor Telepon Sekolah
              </label>
              <input
                type="text"
                value={form.teleponSekolah}
                onChange={(e) =>
                  setForm({ ...form, teleponSekolah: e.target.value })
                }
                placeholder="021-xxxxxxx"
                className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                Tahun Ajaran Aktif
              </label>
              <input
                type="text"
                required
                value={form.tahunAjaran}
                onChange={(e) => setForm({ ...form, tahunAjaran: e.target.value })}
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
                value={form.nominalSppDefault}
                onChange={(e) =>
                  setForm({
                    ...form,
                    nominalSppDefault: Number.parseInt(e.target.value || '0', 10) || 0,
                  })
                }
                className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                Nama Bendahara / Petugas
              </label>
              <input
                type="text"
                value={form.namaBendahara}
                onChange={(e) =>
                  setForm({ ...form, namaBendahara: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white shadow-sm hover:from-[#1E40AF] hover:to-[#0F2952]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-6 lg:col-span-5">
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#1D4ED8]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-[#0F2952]">
                Spreadsheet Terhubung
              </h2>
              <p className="mt-0.5 truncate text-sm text-[#475569]">
                {spreadsheet.title}
              </p>
            </div>
          </div>

          <div className="glass-subtle mt-4 space-y-2 rounded-xl p-3.5 text-xs">
            <div>
              <span className="text-[#64748B]">Mode Koneksi</span>
              <p className="mt-0.5 font-semibold text-[#1D4ED8]">
                {connectionMode === 'gas_direct'
                  ? 'Langsung di Google Apps Script (Tanpa Pop-up)'
                  : connectionMode === 'apps_script'
                    ? 'Google Apps Script (Tanpa Pop-up)'
                    : 'Login Google Resmi (Sheets API)'}
              </p>
            </div>
            <div>
              <span className="text-[#64748B]">ID Spreadsheet</span>
              <p className="mt-0.5 break-all font-mono text-[#0F172A]">
                {spreadsheet.spreadsheetId}
              </p>
            </div>
            <div>
              <span className="text-[#64748B]">Daftar Sheet</span>
              <p className="mt-0.5 font-mono text-[#1E3A8A]">
                {spreadsheet.sheetNames.join(', ')}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 px-3.5 text-xs font-medium text-[#1E3A8A] hover:bg-white"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span>Tautan Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Salin Link Sheets</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 px-3.5 text-xs font-medium text-[#1E3A8A] hover:bg-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Muat Ulang Data</span>
            </button>
            {connectionMode === 'apps_script' && appsScriptUrl && (
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-3.5 text-xs font-semibold text-white shadow-xs hover:from-[#1E40AF] hover:to-[#0F2952]"
              >
                {copiedShareLink ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Link Komputer Lain Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Salin Link Komputer Lain</span>
                  </>
                )}
              </button>
            )}
            {connectionMode === 'oauth' && (
              <button
                type="button"
                onClick={onChangeSpreadsheet}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/85 px-3.5 text-xs font-medium text-[#334155] hover:bg-white"
              >
                Ganti Spreadsheet
              </button>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <h3 className="text-sm font-semibold text-[#0F2952]">
            Cadangan File (Excel / CSV / JSON)
          </h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Unduh salinan data kapan saja sebagai arsip tambahan di komputer sekolah.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onDownloadBackup}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 px-3.5 text-xs font-medium text-[#1E3A8A] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Backup (.json)</span>
            </button>
            <button
              type="button"
              onClick={onExportStudentsCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 px-3.5 text-xs font-medium text-[#1E3A8A] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV Siswa</span>
            </button>
            <button
              type="button"
              onClick={onExportTransactionsCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 px-3.5 text-xs font-medium text-[#1E3A8A] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV Pembayaran</span>
            </button>
          </div>
        </div>

        {connectionMode !== 'gas_direct' && (
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-semibold text-[#0F2952]">
              {connectionMode === 'apps_script' ? 'Koneksi Apps Script' : 'Akun Google'}
            </h3>
            <p className="mt-1 text-xs text-[#475569]">
              {connectionMode === 'apps_script'
                ? 'Terhubung lewat URL Aplikasi Web Google Apps Script.'
                : userEmail}
            </p>
            <button
              type="button"
              onClick={onLogout}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/80 px-3.5 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>
                {connectionMode === 'apps_script'
                  ? 'Putuskan Koneksi'
                  : 'Keluar Akun Google'}
              </span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
