import React, { useState } from 'react';
import { FileSpreadsheet, ShieldCheck, ArrowRight, ReceiptText } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SchoolLogo } from './SchoolLogo';

interface SignedOutLandingProps {
  logoSrc?: string | null;
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  logoSrc,
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen text-[#0F172A]">
      <header className="glass-nav sticky top-0 z-20 border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5 lg:px-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <SchoolLogo logoSrc={logoSrc} size="sm" />
            <span className="text-lg font-bold tracking-tight text-[#0F2952]">
              KasSekolah
            </span>
          </div>
          <nav className="hidden items-center gap-6 text-sm font-medium text-[#334155] md:flex">
            <a
              href="#fitur"
              className="whitespace-nowrap transition-colors hover:text-[#1D4ED8]"
            >
              Fitur Utama
            </a>
            <a
              href="#alur"
              className="whitespace-nowrap transition-colors hover:text-[#1D4ED8]"
            >
              Cara Kerja
            </a>
          </nav>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="h-9 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-60"
            >
              Masuk Akun
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16 pt-8 lg:px-8 lg:pt-12">
        <div className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="glass-panel flex flex-col justify-center rounded-3xl p-8 lg:col-span-6 lg:p-10">
            <div className="flex items-center gap-3">
              <SchoolLogo logoSrc={logoSrc} size="lg" />
              <div className="text-xs font-medium text-[#1E40AF]">
                Sistem Administrasi Keuangan SMP
              </div>
            </div>

            <h1
              className="mt-5 text-3xl font-bold leading-[1.15] tracking-tight text-[#0F172A] sm:text-4xl lg:text-[42px]"
              style={{ textWrap: 'balance' }}
            >
              Pembayaran SPP &amp; uang kegiatan dalam satu loket
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#475569]">
              Terima pembayaran SPP bulanan dan uang kegiatan sekolah sekaligus,
              cetak satu kuitansi gabungan resmi ukuran ringkas atau simpan PDF,
              dan sinkronkan pembukuan langsung ke Google Sheets sekolah Anda.
            </p>

            <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label="Sign in with Google"
              />
            </div>

            {notice && (
              <p className="mt-4 max-w-md rounded-xl border border-red-200 bg-red-50/90 px-4 py-2.5 text-sm text-red-800">
                {notice}
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-blue-100 pt-5 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#1D4ED8]" />
                Terhubung Google Sheets
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ReceiptText className="h-3.5 w-3.5 text-[#1D4ED8]" />
                Kuitansi Gabungan &amp; PDF
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1D4ED8]" />
                Data milik akun sekolah
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="glass-panel relative h-full min-h-[340px] overflow-hidden rounded-3xl p-2.5">
              <div className="relative h-full w-full overflow-hidden rounded-2xl bg-blue-100">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/smp_campus_hero_1798603336248.jpg"
                    alt="Gedung sekolah SMP modern bernuansa biru dan kaca"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-blue-100 to-sky-200 p-8 text-center">
                    <SchoolLogo logoSrc={logoSrc} size="xl" />
                    <p className="mt-4 text-sm font-semibold text-[#0F2952]">
                      Pembukuan SPP &amp; Kegiatan SMP
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Fitur Utama */}
        <section id="fitur" className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="glass-panel glass-interactive rounded-2xl p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">01</div>
            <h2 className="mt-2 text-base font-semibold text-[#0F172A]">
              Kasir Pembayaran Terpadu
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Pilih satu siswa, centang bulan SPP sekaligus cicilan atau pelunasan
              uang kegiatan dalam satu transaksi cepat.
            </p>
          </div>
          <div className="glass-panel glass-interactive rounded-2xl p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">02</div>
            <h2 className="mt-2 text-base font-semibold text-[#0F172A]">
              Satu Kuitansi Resmi SMP
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Pembayaran SPP dan uang kegiatan otomatis tergabung dalam satu
              kuitansi berlogo SMP lengkap dengan subtotal dan terbilang.
            </p>
          </div>
          <div className="glass-panel glass-interactive rounded-2xl p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">03</div>
            <h2 className="mt-2 text-base font-semibold text-[#0F172A]">
              Matriks &amp; Laporan CSV
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              Pantau tunggakan SPP 12 bulan, progres iuran kegiatan per kelas,
              dan unduh rekap CSV siap dibuka di Excel.
            </p>
          </div>
        </section>

        {/* CTA Banner */}
        <section
          id="alur"
          className="glass-blue-card mt-10 rounded-3xl p-8 text-white"
        >
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-lg">
              <h2 className="text-xl font-bold tracking-tight">
                Mulai kelola administrasi sekolah lebih rapi
              </h2>
              <p className="mt-1.5 text-sm text-blue-100">
                Hubungkan akun Google Anda, buat spreadsheet baru otomatis atau
                pakai tautan yang sudah ada, lalu catat pembayaran dalam hitungan detik.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="inline-flex h-11 shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-xl bg-white px-5 text-sm font-semibold text-[#1E40AF] shadow-md transition-all hover:-translate-y-0.5 hover:bg-blue-50 md:self-auto"
            >
              <span>Hubungkan Google Sheets</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
