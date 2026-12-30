import React, { useState } from 'react';
import {
  FileSpreadsheet,
  ShieldCheck,
  ReceiptText,
  Link2,
  Copy,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { SchoolLogo } from './SchoolLogo';
import { GoogleSignInButton } from './GoogleSignInButton';
import { APPS_SCRIPT_TEMPLATE, isValidAppsScriptUrl } from '../lib/appsScriptService';

interface SignedOutLandingProps {
  logoSrc?: string | null;
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
  onConnectAppsScript: (url: string) => Promise<void>;
  isConnectingScript?: boolean;
  scriptError?: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  logoSrc,
  onSignIn,
  isSigningIn,
  notice,
  onConnectAppsScript,
  isConnectingScript = false,
  scriptError,
}) => {
  const [showScriptMode, setShowScriptMode] = useState(false);
  const [scriptUrl, setScriptUrl] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyHost = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleScriptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmed = scriptUrl.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      setLocalError(
        'URL tidak valid. Pastikan berawalan https://script.google.com/macros/s/... dan berakhiran /exec'
      );
      return;
    }
    await onConnectAppsScript(trimmed);
  };

  const showHostCopy = Boolean(notice && currentHost && notice.includes(currentHost));

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:px-8">
      <div className="glass-panel-strong mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl lg:grid-cols-12">
        {/* Left Visual Campus Showcase */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0F2952] via-[#1E3A8A] to-[#1D4ED8] p-7 text-white lg:col-span-6 lg:p-9">
          <img
            src="/src/assets/images/smp_campus_hero_1798603336248.jpg"
            alt="Gedung sekolah SMP"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22 mix-blend-luminosity"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F2952]/95 via-[#0F2952]/60 to-[#1D4ED8]/45" />

          <div className="relative z-10 flex items-center gap-3">
            <SchoolLogo logoSrc={logoSrc} schoolName="KasSekolah" size="md" />
            <div>
              <span className="block text-lg font-bold tracking-tight">KasSekolah</span>
              <span className="block text-xs text-blue-100">
                Administrasi SPP &amp; Uang Kegiatan
              </span>
            </div>
          </div>

          <div className="relative z-10 mt-10 lg:mt-0">
            <h1 className="text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
              Catat SPP dan Uang Kegiatan dalam Satu Pembayaran
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-blue-100/95">
              Satu kasir terpadu untuk pembayaran bulanan dan kegiatan sekolah, kuitansi
              gabungan ukuran kecil siap cetak atau PDF, dan sinkron langsung ke Google
              Sheets sekolah Anda.
            </p>

            <div className="mt-6 space-y-2.5 text-xs text-blue-50">
              <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-blue-200" />
                <span>Terhubung langsung ke Google Sheets milik sekolah</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                <ReceiptText className="h-4 w-4 shrink-0 text-blue-200" />
                <span>Gabung SPP &amp; kegiatan siswa dalam 1 kuitansi PDF</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-200" />
                <span>Akses data dengan izin pemilik akun Google</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In & Zero-Popup Alternative Card */}
        <div className="flex flex-col justify-center p-7 sm:p-9 lg:col-span-6">
          <div>
            <h2 className="text-xl font-bold text-[#0F2952]">
              Hubungkan Google Sheets
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              Masuk dengan akun Google untuk membuat atau membuka spreadsheet sekolah Anda.
            </p>
          </div>

          <div className="mt-6">
            <div className="flex flex-col items-start gap-3">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn || isConnectingScript}
                label="Sign in with Google"
              />
            </div>

            {notice && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs leading-relaxed text-red-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{notice}</p>
                    {showHostCopy && (
                      <button
                        type="button"
                        onClick={handleCopyHost}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                      >
                        {copiedHost ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Domain Disalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Salin Domain: {currentHost}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="my-6 flex items-center gap-3 text-xs text-[#64748B]">
            <div className="h-px flex-1 bg-blue-200/70" />
            <span>atau</span>
            <div className="h-px flex-1 bg-blue-200/70" />
          </div>

          {/* Zero-Popup Alternative: Google Apps Script Web App */}
          <div className="glass-subtle rounded-2xl p-4">
            <button
              type="button"
              onClick={() => setShowScriptMode((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-[#1D4ED8]">
                  <Link2 className="h-4 w-4" />
                </div>
                <div>
                  <span className="block text-sm font-semibold text-[#0F2952]">
                    Sambung Tanpa Pop-up (Apps Script)
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Cocok untuk Vercel — tetap sinkron langsung ke Google Sheets
                  </span>
                </div>
              </div>
              {showScriptMode ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#475569]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#475569]" />
              )}
            </button>

            {showScriptMode && (
              <form onSubmit={handleScriptSubmit} className="mt-4 space-y-3 border-t border-blue-100 pt-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                    URL Web App Google Apps Script
                  </label>
                  <input
                    type="url"
                    required
                    value={scriptUrl}
                    onChange={(e) => setScriptUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white px-3 text-xs outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {(localError || scriptError) && (
                  <p className="text-xs font-medium text-red-700">
                    {localError || scriptError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={isConnectingScript}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-xs font-semibold text-white shadow-xs hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
                  >
                    {isConnectingScript && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Sambungkan Sheets</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        <span>Kode Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Kode Apps Script</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  className="text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                >
                  {showGuide ? 'Sembunyikan cara pasang' : 'Lihat 4 langkah pasang di Google Sheets'}
                </button>

                {showGuide && (
                  <ol className="list-decimal space-y-1 rounded-xl bg-white/80 p-3 pl-7 text-[11px] leading-relaxed text-[#334155]">
                    <li>
                      Buka file Google Sheets Anda, lalu klik menu <strong>Ekstensi → Apps Script</strong>.
                    </li>
                    <li>
                      Hapus kode bawaan, tempel hasil <strong>Salin Kode Apps Script</strong>, lalu simpan (<strong>Ctrl+S</strong>).
                    </li>
                    <li>
                      Klik <strong>Terapkan → Deployment baru</strong> → pilih jenis <strong>Aplikasi web</strong>.
                    </li>
                    <li>
                      Atur <em>Jalankan sebagai</em>: <strong>Saya</strong>, dan <em>Yang memiliki akses</em>: <strong>Siapa saja</strong> → klik <strong>Terapkan</strong>, lalu salin URL <code>/exec</code> ke kolom di atas.
                    </li>
                  </ol>
                )}
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
