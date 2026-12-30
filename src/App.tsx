import React, { useCallback, useRef, useState } from 'react';
import {
  LayoutDashboard,
  WalletCards,
  Users,
  FileBarChart2,
  Settings,
  Download,
  Menu,
  X,
  HardDrive,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  ActivityPaymentRecord,
  ActivityTypeRecord,
  ConfirmState,
  GroupedTransaction,
  NavTab,
  ReceiptData,
  SchoolData,
  SchoolSettings,
  SppPaymentRecord,
  StudentRecord,
} from './types';
import {
  CUSTOM_LOGO_STORAGE_KEY,
  createEmptySchoolData,
  downloadBackupJson,
  loadLocalSchoolData,
  nextRowIndex,
  parseBackupJson,
  saveLocalSchoolData,
} from './lib/localStore';
import { downloadCsv, formatDateIndo, formatRupiah, getTodayISO } from './utils/format';
import { SchoolLogo } from './components/SchoolLogo';
import { ConfirmModal } from './components/ConfirmModal';
import { ReceiptModal } from './components/ReceiptModal';
import { DashboardView } from './components/views/DashboardView';
import { PaymentSubTab, PaymentsView } from './components/views/PaymentsView';
import { StudentsView } from './components/views/StudentsView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'pembayaran', label: 'Pembayaran', icon: WalletCards },
  { id: 'siswa', label: 'Data Siswa', icon: Users },
  { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export default function App() {
  const [schoolData, setSchoolData] = useState<SchoolData>(() => loadLocalSchoolData());
  const dataRef = useRef<SchoolData>(schoolData);
  dataRef.current = schoolData;
  const [customLogo, setCustomLogo] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<NavTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [paymentPrefill, setPaymentPrefill] = useState<{
    id: number;
    subTab: PaymentSubTab;
    nis?: string;
    month?: string;
    activityId?: string;
  } | null>(null);

  const effectiveLogo = customLogo || schoolData.settings.logoUrl || null;

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  const persistSchoolData = useCallback(
    (updater: (prev: SchoolData) => SchoolData): boolean => {
      try {
        const nextData = updater(dataRef.current);
        saveLocalSchoolData(nextData);
        dataRef.current = nextData;
        setSchoolData(nextData);
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan data di penyimpanan browser.';
        showToast('error', message);
        return false;
      }
    },
    [showToast]
  );

  const handleUpdateLocalLogo = useCallback(
    (dataUrl: string | null) => {
      setCustomLogo(dataUrl);
      try {
        if (dataUrl) localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
        else localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
      } catch {
        showToast('error', 'Ukuran logo terlalu besar untuk penyimpanan browser.');
        return;
      }
      showToast('success', dataUrl ? 'Logo sekolah berhasil diperbarui.' : 'Logo sekolah dihapus.');
    },
    [showToast]
  );

  // --- Unified Payment Submission (SPP + Activity combined in 1 checkout & 1 receipt!) ---
  const handleSubmitUnifiedPayment = (
    sppRows: Omit<SppPaymentRecord, 'rowIndex'>[],
    activityRows: Omit<ActivityPaymentRecord, 'rowIndex'>[],
    onSuccessReceipt: ReceiptData
  ) => {
    const ok = persistSchoolData((prev) => {
      let nextSppIdx = nextRowIndex(prev.sppPayments);
      const newSppRows: SppPaymentRecord[] = sppRows.map((row) => ({
        ...row,
        rowIndex: nextSppIdx++,
      }));

      let nextActIdx = nextRowIndex(prev.activityPayments);
      const newActRows: ActivityPaymentRecord[] = activityRows.map((row) => ({
        ...row,
        rowIndex: nextActIdx++,
      }));

      return {
        ...prev,
        sppPayments: [...prev.sppPayments, ...newSppRows],
        activityPayments: [...prev.activityPayments, ...newActRows],
      };
    });

    if (ok) {
      showToast(
        'success',
        onSuccessReceipt.jenis === 'Gabungan'
          ? 'Pembayaran gabungan berhasil dicatat.'
          : 'Pembayaran berhasil dicatat.'
      );
      setReceipt(onSuccessReceipt);
    }
  };

  const handleDeleteGroupedTx = (tx: GroupedTransaction) => {
    const sppRowsToDelete = new Set(tx.sppRows.map((r) => r.rowIndex));
    const actRowsToDelete = new Set(tx.activityRows.map((r) => r.rowIndex));
    const totalRows = sppRowsToDelete.size + actRowsToDelete.size;
    if (totalRows === 0) return;

    setConfirmState({
      open: true,
      title: `Hapus kuitansi ${tx.groupId}?`,
      description: `${totalRows} baris transaksi (${tx.sppRows.length} SPP, ${tx.activityRows.length} kegiatan) akan dihapus permanen dari perangkat ini.`,
      details: [
        { label: 'Siswa', value: `${tx.namaSiswa} (${tx.kelas})` },
        { label: 'Jenis', value: tx.jenis },
        { label: 'Total', value: formatRupiah(tx.total) },
      ],
      confirmLabel: 'Hapus Kuitansi',
      variant: 'danger',
      onConfirm: () => {
        const ok = persistSchoolData((prev) => ({
          ...prev,
          sppPayments: prev.sppPayments.filter((r) => !sppRowsToDelete.has(r.rowIndex)),
          activityPayments: prev.activityPayments.filter((r) => !actRowsToDelete.has(r.rowIndex)),
        }));
        if (ok) showToast('success', `Kuitansi ${tx.groupId} berhasil dihapus.`);
      },
    });
  };

  const handleSaveSettings = (next: SchoolSettings) => {
    const ok = persistSchoolData((prev) => ({
      ...prev,
      settings: next,
    }));
    if (ok) showToast('success', 'Pengaturan sekolah berhasil disimpan.');
  };

  const handleAddStudents = (students: Omit<StudentRecord, 'rowIndex'>[]) => {
    const ok = persistSchoolData((prev) => {
      let nextIdx = nextRowIndex(prev.students);
      const newRows: StudentRecord[] = students.map((s) => ({
        ...s,
        rowIndex: nextIdx++,
      }));
      return {
        ...prev,
        students: [...prev.students, ...newRows],
      };
    });
    if (ok) showToast('success', `${students.length} data siswa berhasil disimpan.`);
  };

  const handleUpdateStudent = (student: StudentRecord) => {
    const ok = persistSchoolData((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.rowIndex === student.rowIndex ? student : s)),
    }));
    if (ok) showToast('success', 'Data siswa berhasil diperbarui.');
  };

  const handleDeleteStudent = (student: StudentRecord) => {
    setConfirmState({
      open: true,
      title: `Hapus siswa "${student.namaLengkap}"?`,
      description:
        'Data siswa akan dihapus dari daftar siswa. Riwayat pembayaran sebelumnya tetap tersimpan.',
      details: [
        { label: 'NIS', value: student.nis },
        { label: 'Kelas', value: student.kelas },
      ],
      confirmLabel: 'Hapus Siswa',
      variant: 'danger',
      onConfirm: () => {
        const ok = persistSchoolData((prev) => ({
          ...prev,
          students: prev.students.filter((s) => s.rowIndex !== student.rowIndex),
        }));
        if (ok) showToast('success', `Siswa "${student.namaLengkap}" dihapus.`);
      },
    });
  };

  const handleSaveActivity = (
    activity: Omit<ActivityTypeRecord, 'rowIndex'>,
    existingRow?: ActivityTypeRecord
  ) => {
    const ok = persistSchoolData((prev) => {
      if (existingRow) {
        return {
          ...prev,
          activities: prev.activities.map((a) =>
            a.rowIndex === existingRow.rowIndex
              ? { ...activity, rowIndex: existingRow.rowIndex }
              : a
          ),
        };
      }
      const nextIdx = nextRowIndex(prev.activities);
      return {
        ...prev,
        activities: [...prev.activities, { ...activity, rowIndex: nextIdx }],
      };
    });
    if (ok) {
      showToast(
        'success',
        existingRow
          ? 'Jenis kegiatan berhasil diperbarui.'
          : 'Jenis kegiatan baru berhasil ditambahkan.'
      );
    }
  };

  const handleDeleteActivity = (activity: ActivityTypeRecord) => {
    setConfirmState({
      open: true,
      title: `Hapus jenis kegiatan "${activity.namaKegiatan}"?`,
      description:
        'Jenis kegiatan akan dihapus dari daftar. Riwayat pembayaran sebelumnya tetap tersimpan.',
      details: [
        { label: 'Tarif', value: formatRupiah(activity.nominal) },
        { label: 'Target Kelas', value: activity.targetKelas },
      ],
      confirmLabel: 'Hapus Kegiatan',
      variant: 'danger',
      onConfirm: () => {
        const ok = persistSchoolData((prev) => ({
          ...prev,
          activities: prev.activities.filter((a) => a.rowIndex !== activity.rowIndex),
        }));
        if (ok) showToast('success', 'Jenis kegiatan berhasil dihapus.');
      },
    });
  };

  const handleDownloadBackup = () => {
    downloadBackupJson(schoolData, customLogo);
    showToast('success', 'File backup berhasil diunduh.');
  };

  const handleRestoreBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(String(reader.result ?? ''));
        setConfirmState({
          open: true,
          title: 'Pulihkan data dari file backup?',
          description:
            'Data saat ini di browser akan diganti dengan isi file backup. Pastikan file yang dipilih sudah benar.',
          details: [
            { label: 'Nama Sekolah', value: parsed.data.settings.namaSekolah },
            { label: 'Total Siswa', value: `${parsed.data.students.length} siswa` },
            { label: 'Bayar SPP', value: `${parsed.data.sppPayments.length} baris` },
            { label: 'Bayar Kegiatan', value: `${parsed.data.activityPayments.length} baris` },
            ...(parsed.exportedAt
              ? [{ label: 'Tanggal Backup', value: formatDateIndo(parsed.exportedAt) }]
              : []),
          ],
          confirmLabel: 'Ya, Pulihkan Data',
          onConfirm: () => {
            try {
              saveLocalSchoolData(parsed.data);
              setSchoolData(parsed.data);
              if (parsed.customLogo !== undefined) {
                setCustomLogo(parsed.customLogo);
                try {
                  if (parsed.customLogo) {
                    localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, parsed.customLogo);
                  } else {
                    localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
                  }
                } catch {
                  // ignore logo quota errors
                }
              }
              showToast('success', 'Data berhasil dipulihkan dari file backup.');
            } catch (err) {
              showToast(
                'error',
                err instanceof Error ? err.message : 'Gagal menyimpan data hasil backup.'
              );
            }
          },
        });
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Gagal membaca file backup.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleExportStudentsCsv = () => {
    downloadCsv(
      `Data_Siswa_${getTodayISO()}.csv`,
      ['NIS', 'Nama Lengkap', 'Kelas', 'Nama Wali', 'No HP Wali', 'Nominal SPP', 'Status'],
      schoolData.students.map((s) => [
        s.nis,
        s.namaLengkap,
        s.kelas,
        s.namaWali,
        s.noHpWali,
        s.nominalSpp,
        s.status,
      ])
    );
    showToast('success', 'CSV data siswa berhasil diunduh.');
  };

  const handleExportTransactionsCsv = () => {
    const rows: (string | number)[][] = [
      ...schoolData.sppPayments.map((p) => [
        'SPP',
        p.idTransaksi,
        p.tanggalBayar,
        p.nis,
        p.namaSiswa,
        p.kelas,
        `${p.bulan} (${p.tahunAjaran})`,
        p.nominal,
        p.metode,
        p.petugas,
        p.catatan,
      ]),
      ...schoolData.activityPayments.map((p) => [
        'Kegiatan',
        p.idTransaksi,
        p.tanggalBayar,
        p.nis,
        p.namaSiswa,
        p.kelas,
        p.namaKegiatan,
        p.nominal,
        p.metode,
        p.petugas,
        p.catatan,
      ]),
    ];
    downloadCsv(
      `Semua_Pembayaran_${getTodayISO()}.csv`,
      [
        'Jenis',
        'No Transaksi',
        'Tanggal Bayar',
        'NIS',
        'Nama Siswa',
        'Kelas',
        'Rincian',
        'Nominal',
        'Metode',
        'Petugas',
        'Catatan',
      ],
      rows
    );
    showToast('success', 'CSV semua pembayaran berhasil diunduh.');
  };

  const handleResetAllData = () => {
    setConfirmState({
      open: true,
      title: 'Hapus seluruh data lokal?',
      description:
        'Semua data siswa, pembayaran SPP, jenis kegiatan, dan pembayaran kegiatan di browser ini akan dikosongkan. Tindakan ini tidak bisa dibatalkan tanpa file backup.',
      details: [
        { label: 'Siswa', value: `${schoolData.students.length} siswa` },
        { label: 'Transaksi SPP', value: `${schoolData.sppPayments.length} baris` },
        { label: 'Transaksi Kegiatan', value: `${schoolData.activityPayments.length} baris` },
      ],
      confirmLabel: 'Ya, Kosongkan Semua',
      variant: 'danger',
      onConfirm: () => {
        const empty = createEmptySchoolData();
        try {
          saveLocalSchoolData(empty);
          setSchoolData(empty);
          showToast('success', 'Semua data lokal telah dikosongkan.');
        } catch (err) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'Gagal menghapus data lokal.'
          );
        }
      },
    });
  };

  const openPayments = (subTab: PaymentSubTab = 'kasir', nis?: string) => {
    setActiveTab('pembayaran');
    setPaymentPrefill({ id: Date.now(), subTab, nis });
  };

  const pageTitleMap: Record<NavTab, string> = {
    ringkasan: 'Ringkasan',
    pembayaran: 'Pembayaran SPP & Kegiatan',
    siswa: 'Data Siswa',
    laporan: 'Laporan & Rekap',
    pengaturan: 'Pengaturan',
  };

  return (
    <div className="flex min-h-screen text-[#0F172A]">
      {/* Frosted Glass Desktop Sidebar */}
      <aside className="glass-nav no-print hidden w-64 shrink-0 flex-col border-r lg:flex">
        <div className="flex h-20 items-center gap-3 border-b border-blue-100/80 px-5">
          <SchoolLogo
            logoSrc={effectiveLogo}
            schoolName={schoolData.settings.namaSekolah}
            size="md"
          />
          <div className="min-w-0">
            <span className="block truncate text-base font-bold tracking-tight text-[#0F2952]">
              KasSekolah
            </span>
            <span className="block truncate text-[11px] font-medium text-[#1D4ED8]">
              {schoolData.settings.namaSekolah}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-11 w-full items-center gap-3 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-md shadow-blue-900/15'
                    : 'text-[#334155] hover:bg-blue-50/80 hover:text-[#1D4ED8]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-blue-100/80 p-4">
          <div className="glass-subtle rounded-xl p-3">
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
              <span className="truncate font-semibold text-[#0F2952]">
                Penyimpanan Lokal
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Tersimpan otomatis di perangkat ini tanpa login.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-white/75 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-white hover:text-[#0F2952]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Simpan Backup</span>
          </button>
        </div>
      </aside>

      {/* Mobile Glass Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F2952]/35 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="glass-panel-strong relative flex w-64 flex-col">
            <div className="flex h-16 items-center justify-between border-b border-blue-100 px-5">
              <div className="flex items-center gap-2.5">
                <SchoolLogo
                  logoSrc={effectiveLogo}
                  schoolName={schoolData.settings.namaSekolah}
                  size="sm"
                />
                <span className="text-base font-bold text-[#0F2952]">KasSekolah</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#475569] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold ${
                      active
                        ? 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-sm'
                        : 'text-[#334155] hover:bg-blue-50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-blue-100/80 p-4">
              <button
                type="button"
                onClick={() => {
                  handleDownloadBackup();
                  setMobileMenuOpen(false);
                }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 text-xs font-semibold text-[#1E3A8A]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Simpan Backup</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-nav no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-white/80 text-[#0F2952] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <SchoolLogo
                logoSrc={effectiveLogo}
                schoolName={schoolData.settings.namaSekolah}
                size="sm"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span className="hidden truncate sm:inline">
                  {schoolData.settings.namaSekolah}
                </span>
                <span className="hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="whitespace-nowrap text-sm font-semibold text-[#0F2952]">
                  {pageTitleMap[activeTab]}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-white/80 px-3 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Backup Data</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'ringkasan' && (
            <DashboardView
              data={schoolData}
              onNavigate={setActiveTab}
              onOpenKasir={(subTab) => openPayments(subTab ?? 'kasir')}
              onViewReceipt={setReceipt}
            />
          )}
          {activeTab === 'pembayaran' && (
            <PaymentsView
              data={schoolData}
              defaultPetugas={schoolData.settings.namaBendahara || 'Bendahara'}
              prefill={paymentPrefill}
              onSubmitUnifiedPayment={handleSubmitUnifiedPayment}
              onDeleteGroupedTx={handleDeleteGroupedTx}
              onSaveActivity={handleSaveActivity}
              onDeleteActivity={handleDeleteActivity}
              onViewReceipt={setReceipt}
            />
          )}
          {activeTab === 'siswa' && (
            <StudentsView
              data={schoolData}
              onAddStudents={handleAddStudents}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onPayForStudent={(nis) => openPayments('kasir', nis)}
            />
          )}
          {activeTab === 'laporan' && (
            <ReportsView
              data={schoolData}
              logoSrc={effectiveLogo}
              onViewReceipt={setReceipt}
            />
          )}
          {activeTab === 'pengaturan' && (
            <SettingsView
              data={schoolData}
              logoSrc={customLogo}
              onUpdateLocalLogo={handleUpdateLocalLogo}
              onSaveSettings={handleSaveSettings}
              onDownloadBackup={handleDownloadBackup}
              onRestoreBackup={handleRestoreBackup}
              onExportStudentsCsv={handleExportStudentsCsv}
              onExportTransactionsCsv={handleExportTransactionsCsv}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      <ConfirmModal state={confirmState} onClose={() => setConfirmState(null)} />

      <ReceiptModal
        receipt={receipt}
        settings={schoolData.settings}
        logoSrc={effectiveLogo}
        onClose={() => setReceipt(null)}
      />

      {toast && (
        <div
          className={`glass-panel-strong no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold ${
            toast.type === 'success'
              ? 'border-blue-200 text-[#0F2952]'
              : 'border-red-200 text-red-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
