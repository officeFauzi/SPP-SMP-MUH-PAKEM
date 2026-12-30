import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  LayoutDashboard,
  WalletCards,
  Users,
  FileBarChart2,
  Settings,
  RefreshCw,
  Menu,
  X,
  LogOut,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Loader2,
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
  SpreadsheetInfo,
  SppPaymentRecord,
  StudentRecord,
} from './types';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/firebaseAuth';
import {
  REQUIRED_TABS,
  SheetsApiError,
  TAB_ACTIVITIES,
  TAB_ACTIVITY_PAYMENTS,
  TAB_SPP,
  TAB_STUDENTS,
  appendActivity,
  appendActivityPayment,
  appendSppPayments,
  appendStudents,
  createSchoolSpreadsheet,
  deleteMultipleSheetRows,
  deleteSheetRow,
  fetchAllSchoolData,
  getSpreadsheetMetadata,
  initializeMissingTabs,
  saveSchoolSettings,
  updateActivity,
  updateStudent,
} from './lib/sheetsService';
import { formatRupiah, getDefaultAcademicYear } from './utils/format';
import { SchoolLogo } from './components/SchoolLogo';
import { SignedOutLanding } from './components/SignedOutLanding';
import { ConnectSheetView } from './components/ConnectSheetView';
import { ConfirmModal } from './components/ConfirmModal';
import { ReceiptModal } from './components/ReceiptModal';
import { DashboardView } from './components/views/DashboardView';
import { PaymentSubTab, PaymentsView } from './components/views/PaymentsView';
import { StudentsView } from './components/views/StudentsView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';

const SPREADSHEET_STORAGE_KEY = 'kassekolah_spreadsheet_id';
const CUSTOM_LOGO_STORAGE_KEY = 'kassekolah_custom_logo';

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

const EMPTY_DATA: SchoolData = {
  settings: {
    namaSekolah: 'SMP Anda',
    alamatSekolah: '',
    teleponSekolah: '',
    tahunAjaran: getDefaultAcademicYear(),
    nominalSppDefault: 250000,
    namaBendahara: '',
  },
  students: [],
  sppPayments: [],
  activities: [],
  activityPayments: [],
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SPREADSHEET_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [spreadsheetInfo, setSpreadsheetInfo] = useState<SpreadsheetInfo | null>(null);
  const [sheetIdMap, setSheetIdMap] = useState<Record<string, number>>({});
  const [schoolData, setSchoolData] = useState<SchoolData>(EMPTY_DATA);
  const [customLogo, setCustomLogo] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const effectiveLogo = customLogo || schoolData.settings.logoUrl || null;

  const handleUpdateLocalLogo = useCallback(
    (dataUrl: string | null) => {
      setCustomLogo(dataUrl);
      try {
        if (dataUrl) localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
        else localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
      } catch {
        // ignore storage quota errors
      }
      setToast({
        type: 'success',
        message: dataUrl ? 'Logo sekolah berhasil diperbarui.' : 'Logo sekolah dihapus.',
      });
      setTimeout(() => setToast(null), 3000);
    },
    []
  );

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

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3500);
  }, []);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof SheetsApiError && err.status === 401) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice('Sesi Google Anda berakhir. Silakan masuk kembali untuk melanjutkan.');
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menghubungi Google Sheets.';
      setSheetError(message);
      showToast('error', message);
    },
    [showToast]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const loadSheetData = useCallback(
    async (id: string, accessToken: string) => {
      setIsLoadingData(true);
      setSheetError(null);
      try {
        const result = await fetchAllSchoolData(
          id,
          accessToken,
          user?.displayName ? `SMP (${user.displayName})` : 'SMP Anda'
        );
        setSpreadsheetInfo(result.info);
        setSheetIdMap(result.sheetIdMap);
        setSchoolData(result.data);
      } catch (err) {
        handleApiError(err);
      } finally {
        setIsLoadingData(false);
      }
    },
    [handleApiError, user?.displayName]
  );

  useEffect(() => {
    if (!needsAuth && token && spreadsheetId && !spreadsheetInfo && !isLoadingData) {
      loadSheetData(spreadsheetId, token);
    }
  }, [needsAuth, token, spreadsheetId, spreadsheetInfo, isLoadingData, loadSheetData]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      if (spreadsheetId) {
        await loadSheetData(spreadsheetId, result.accessToken);
      }
    } catch {
      setAuthNotice(
        'Proses masuk Google dibatalkan atau terblokir. Izinkan pop-up browser lalu coba lagi.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setSpreadsheetInfo(null);
    setSchoolData(EMPTY_DATA);
  };

  const saveSpreadsheetPointer = (id: string | null) => {
    setSpreadsheetId(id);
    try {
      if (id) localStorage.setItem(SPREADSHEET_STORAGE_KEY, id);
      else localStorage.removeItem(SPREADSHEET_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleCreateSpreadsheet = async (title: string, settings: SchoolSettings) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken) return;
    setConfirmState({
      open: true,
      title: 'Buat spreadsheet baru di Google Sheets?',
      description: `Aplikasi akan membuat file Google Sheets "${title}" di akun Google Anda lengkap dengan lembar kerja Data_Siswa, Pembayaran_SPP, Jenis_Kegiatan, Pembayaran_Kegiatan, dan Pengaturan.`,
      details: [
        { label: 'Nama Sekolah', value: settings.namaSekolah },
        { label: 'Tahun Ajaran', value: settings.tahunAjaran },
        { label: 'Tarif SPP Default', value: formatRupiah(settings.nominalSppDefault) },
      ],
      confirmLabel: 'Ya, Buat Spreadsheet',
      onConfirm: async () => {
        try {
          setIsLoadingData(true);
          const info = await createSchoolSpreadsheet(title, settings, activeToken);
          saveSpreadsheetPointer(info.spreadsheetId);
          setSpreadsheetInfo(info);
          await loadSheetData(info.spreadsheetId, activeToken);
          showToast('success', 'Spreadsheet baru berhasil dibuat dan terhubung.');
        } catch (err) {
          handleApiError(err);
        } finally {
          setIsLoadingData(false);
        }
      },
    });
  };

  const handleConnectExisting = async (id: string) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken) return;
    setSheetError(null);
    try {
      const { info } = await getSpreadsheetMetadata(id, activeToken);
      const missing = REQUIRED_TABS.filter((t) => !info.sheetNames.includes(t));
      if (missing.length > 0) {
        setConfirmState({
          open: true,
          title: 'Siapkan lembar kerja yang belum ada?',
          description: `Spreadsheet "${info.title}" belum memiliki ${missing.length} sheet wajib (${missing.join(', ')}). Tambahkan sheet tersebut sekarang? Data di tab lain tidak akan diubah.`,
          details: [
            { label: 'Judul File', value: info.title },
            { label: 'Sheet Ditambahkan', value: `${missing.length} sheet` },
          ],
          confirmLabel: 'Ya, Tambahkan & Hubungkan',
          onConfirm: async () => {
            try {
              setIsLoadingData(true);
              await initializeMissingTabs(
                id,
                info.sheetNames,
                {
                  ...EMPTY_DATA.settings,
                  namaSekolah: info.title,
                  namaBendahara: user?.displayName ?? '',
                },
                activeToken
              );
              saveSpreadsheetPointer(id);
              await loadSheetData(id, activeToken);
              showToast('success', 'Spreadsheet berhasil terhubung.');
            } catch (err) {
              handleApiError(err);
            } finally {
              setIsLoadingData(false);
            }
          },
        });
      } else {
        saveSpreadsheetPointer(id);
        await loadSheetData(id, activeToken);
        showToast('success', `Terhubung ke "${info.title}".`);
      }
    } catch (err) {
      handleApiError(err);
    }
  };

  const refreshData = async () => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;
    await loadSheetData(spreadsheetId, activeToken);
    showToast('success', 'Data diperbarui dari Google Sheets.');
  };

  // --- Unified Payment Submission (SPP + Activity combined in 1 checkout & 1 receipt!) ---
  const handleSubmitUnifiedPayment = (
    sppRows: Omit<SppPaymentRecord, 'rowIndex'>[],
    activityRows: Omit<ActivityPaymentRecord, 'rowIndex'>[],
    onSuccessReceipt: ReceiptData
  ) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;

    const details: { label: string; value: string }[] = [
      { label: 'No. Kuitansi', value: onSuccessReceipt.idTransaksi },
      { label: 'Siswa', value: `${onSuccessReceipt.namaSiswa} (${onSuccessReceipt.kelas})` },
    ];
    if (sppRows.length > 0) {
      details.push({
        label: 'SPP Bulanan',
        value: sppRows.map((p) => p.bulan).join(', '),
      });
    }
    if (activityRows.length > 0) {
      details.push({
        label: 'Uang Kegiatan',
        value: activityRows.map((p) => p.namaKegiatan).join(', '),
      });
    }
    details.push({ label: 'Metode', value: onSuccessReceipt.metode });
    details.push({ label: 'Total Bayar', value: formatRupiah(onSuccessReceipt.total) });

    setConfirmState({
      open: true,
      title:
        onSuccessReceipt.jenis === 'Gabungan'
          ? 'Simpan pembayaran gabungan SPP & kegiatan?'
          : 'Simpan pembayaran ke Google Sheets?',
      description:
        onSuccessReceipt.jenis === 'Gabungan'
          ? `${sppRows.length} baris SPP dan ${activityRows.length} baris uang kegiatan akan dicatat dengan satu nomor kuitansi gabungan.`
          : 'Transaksi ini akan langsung ditambahkan ke Google Sheets sekolah Anda.',
      details,
      confirmLabel: 'Simpan & Buka Kuitansi',
      onConfirm: async () => {
        try {
          if (sppRows.length > 0) {
            await appendSppPayments(spreadsheetId, sppRows, activeToken);
          }
          for (const row of activityRows) {
            await appendActivityPayment(spreadsheetId, row, activeToken);
          }
          await loadSheetData(spreadsheetId, activeToken);
          showToast(
            'success',
            onSuccessReceipt.jenis === 'Gabungan'
              ? 'Pembayaran gabungan berhasil dicatat.'
              : 'Pembayaran berhasil dicatat.'
          );
          setReceipt(onSuccessReceipt);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleDeleteGroupedTx = (tx: GroupedTransaction) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;

    const deletions: { sheetId: number; rowIndex: number }[] = [];
    const sppSheetId = sheetIdMap[TAB_SPP];
    const actSheetId = sheetIdMap[TAB_ACTIVITY_PAYMENTS];

    if (sppSheetId !== undefined) {
      tx.sppRows.forEach((r) => deletions.push({ sheetId: sppSheetId, rowIndex: r.rowIndex }));
    }
    if (actSheetId !== undefined) {
      tx.activityRows.forEach((r) =>
        deletions.push({ sheetId: actSheetId, rowIndex: r.rowIndex })
      );
    }
    if (deletions.length === 0) return;

    setConfirmState({
      open: true,
      title: `Hapus kuitansi ${tx.groupId}?`,
      description: `${deletions.length} baris transaksi (${tx.sppRows.length} SPP, ${tx.activityRows.length} kegiatan) akan dihapus permanen dari Google Sheets.`,
      details: [
        { label: 'Siswa', value: `${tx.namaSiswa} (${tx.kelas})` },
        { label: 'Jenis', value: tx.jenis },
        { label: 'Total', value: formatRupiah(tx.total) },
      ],
      confirmLabel: 'Hapus Kuitansi',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteMultipleSheetRows(spreadsheetId, deletions, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', `Kuitansi ${tx.groupId} berhasil dihapus.`);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleSaveSettings = (next: SchoolSettings) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;
    setConfirmState({
      open: true,
      title: 'Perbarui pengaturan sekolah di spreadsheet?',
      description:
        'Perubahan profil sekolah, tahun ajaran aktif, dan tarif SPP default akan disimpan ke tab Pengaturan.',
      details: [
        { label: 'Nama Sekolah', value: next.namaSekolah },
        { label: 'Tahun Ajaran', value: next.tahunAjaran },
        { label: 'Tarif SPP Default', value: formatRupiah(next.nominalSppDefault) },
      ],
      confirmLabel: 'Simpan Pengaturan',
      onConfirm: async () => {
        try {
          await saveSchoolSettings(spreadsheetId, next, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', 'Pengaturan berhasil disimpan ke Google Sheets.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleAddStudents = (students: Omit<StudentRecord, 'rowIndex'>[]) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;
    const isBulk = students.length > 1;
    setConfirmState({
      open: true,
      title: isBulk
        ? `Tambahkan ${students.length} siswa ke Google Sheets?`
        : `Tambahkan siswa "${students[0]?.namaLengkap}"?`,
      description: isBulk
        ? `${students.length} baris siswa baru akan ditambahkan ke tab Data_Siswa.`
        : 'Data siswa baru akan ditambahkan ke tab Data_Siswa di spreadsheet Anda.',
      details: isBulk
        ? [
            { label: 'Jumlah Siswa', value: `${students.length} siswa` },
            { label: 'Sheet Tujuan', value: TAB_STUDENTS },
          ]
        : [
            { label: 'NIS', value: students[0]?.nis ?? '-' },
            { label: 'Kelas', value: students[0]?.kelas ?? '-' },
            { label: 'Tarif SPP', value: formatRupiah(students[0]?.nominalSpp ?? 0) },
          ],
      confirmLabel: isBulk ? `Impor ${students.length} Siswa` : 'Simpan Siswa',
      onConfirm: async () => {
        try {
          await appendStudents(spreadsheetId, students, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', `${students.length} data siswa berhasil disimpan.`);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleUpdateStudent = (student: StudentRecord) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;
    setConfirmState({
      open: true,
      title: `Perbarui data siswa "${student.namaLengkap}"?`,
      description: `Baris ${student.rowIndex} pada tab Data_Siswa akan diperbarui.`,
      details: [
        { label: 'NIS', value: student.nis },
        { label: 'Kelas', value: student.kelas },
        { label: 'Tarif SPP', value: formatRupiah(student.nominalSpp) },
        { label: 'Status', value: student.status },
      ],
      confirmLabel: 'Perbarui Data',
      onConfirm: async () => {
        try {
          await updateStudent(spreadsheetId, student, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', 'Data siswa berhasil diperbarui.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleDeleteStudent = (student: StudentRecord) => {
    const activeToken = getAccessToken() || token;
    const sheetId = sheetIdMap[TAB_STUDENTS];
    if (!activeToken || !spreadsheetId || sheetId === undefined) return;
    setConfirmState({
      open: true,
      title: `Hapus siswa "${student.namaLengkap}"?`,
      description:
        'Baris data siswa akan dihapus permanen dari tab Data_Siswa. Riwayat pembayaran lama tetap tersimpan.',
      details: [
        { label: 'NIS', value: student.nis },
        { label: 'Kelas', value: student.kelas },
      ],
      confirmLabel: 'Hapus Siswa',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteSheetRow(spreadsheetId, sheetId, student.rowIndex, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', `Siswa "${student.namaLengkap}" dihapus.`);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleSaveActivity = (
    activity: Omit<ActivityTypeRecord, 'rowIndex'>,
    existingRow?: ActivityTypeRecord
  ) => {
    const activeToken = getAccessToken() || token;
    if (!activeToken || !spreadsheetId) return;
    setConfirmState({
      open: true,
      title: existingRow
        ? `Perbarui kegiatan "${activity.namaKegiatan}"?`
        : `Tambahkan kegiatan "${activity.namaKegiatan}"?`,
      description: existingRow
        ? `Data pada baris ${existingRow.rowIndex} di tab Jenis_Kegiatan akan diperbarui.`
        : 'Jenis kegiatan baru akan ditambahkan ke tab Jenis_Kegiatan.',
      details: [
        { label: 'Kategori', value: activity.kategori },
        { label: 'Tarif / Siswa', value: formatRupiah(activity.nominal) },
        { label: 'Target Kelas', value: activity.targetKelas },
      ],
      confirmLabel: existingRow ? 'Perbarui Kegiatan' : 'Simpan Kegiatan',
      onConfirm: async () => {
        try {
          if (existingRow) {
            await updateActivity(
              spreadsheetId,
              { ...activity, rowIndex: existingRow.rowIndex },
              activeToken
            );
          } else {
            await appendActivity(spreadsheetId, activity, activeToken);
          }
          await loadSheetData(spreadsheetId, activeToken);
          showToast(
            'success',
            existingRow
              ? 'Jenis kegiatan berhasil diperbarui.'
              : 'Jenis kegiatan baru berhasil ditambahkan.'
          );
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleDeleteActivity = (activity: ActivityTypeRecord) => {
    const activeToken = getAccessToken() || token;
    const sheetId = sheetIdMap[TAB_ACTIVITIES];
    if (!activeToken || !spreadsheetId || sheetId === undefined) return;
    setConfirmState({
      open: true,
      title: `Hapus jenis kegiatan "${activity.namaKegiatan}"?`,
      description:
        'Baris kegiatan akan dihapus dari tab Jenis_Kegiatan. Riwayat pembayaran sebelumnya tetap aman.',
      details: [
        { label: 'Tarif', value: formatRupiah(activity.nominal) },
        { label: 'Target Kelas', value: activity.targetKelas },
      ],
      confirmLabel: 'Hapus Kegiatan',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteSheetRow(spreadsheetId, sheetId, activity.rowIndex, activeToken);
          await loadSheetData(spreadsheetId, activeToken);
          showToast('success', 'Jenis kegiatan berhasil dihapus.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const openPayments = (subTab: PaymentSubTab = 'kasir', nis?: string) => {
    setActiveTab('pembayaran');
    setPaymentPrefill({ id: Date.now(), subTab, nis });
  };

  // --- Gate Screens ---

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#334155]">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#1D4ED8]" />
        <span>Memeriksa sesi akun...</span>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <SignedOutLanding
        logoSrc={effectiveLogo}
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  if (!spreadsheetId || (!spreadsheetInfo && !isLoadingData)) {
    return (
      <>
        <ConnectSheetView
          logoSrc={effectiveLogo}
          userName={user?.displayName ?? ''}
          userEmail={user?.email ?? ''}
          onCreateNew={handleCreateSpreadsheet}
          onConnectExisting={handleConnectExisting}
          onLogout={handleLogout}
          errorMessage={sheetError}
          onClearError={() => setSheetError(null)}
        />
        <ConfirmModal state={confirmState} onClose={() => setConfirmState(null)} />
      </>
    );
  }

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
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
              <span className="truncate font-semibold text-[#0F2952]">
                {spreadsheetInfo?.title || 'Spreadsheet'}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-white/75 text-xs font-medium text-[#334155] transition-colors hover:bg-white hover:text-[#0F172A]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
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
                <span className="whitespace-nowrap font-semibold text-[#0F2952] text-sm">
                  {pageTitleMap[activeTab]}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={refreshData}
              disabled={isLoadingData}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-white/80 px-3 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-white disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Sinkronkan</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {sheetError && (
            <div className="no-print mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{sheetError}</span>
              </div>
              <button
                type="button"
                onClick={refreshData}
                className="shrink-0 whitespace-nowrap font-semibold underline"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {isLoadingData && !spreadsheetInfo ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="glass-panel h-28 animate-pulse rounded-2xl"
                  />
                ))}
              </div>
              <div className="glass-panel h-64 animate-pulse rounded-2xl" />
            </div>
          ) : (
            <>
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
                  defaultPetugas={user?.displayName ?? ''}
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
              {activeTab === 'pengaturan' && spreadsheetInfo && (
                <SettingsView
                  settings={schoolData.settings}
                  spreadsheet={spreadsheetInfo}
                  userEmail={user?.email ?? ''}
                  logoSrc={customLogo}
                  onUpdateLocalLogo={handleUpdateLocalLogo}
                  onSaveSettings={handleSaveSettings}
                  onRefresh={refreshData}
                  onChangeSpreadsheet={() => {
                    saveSpreadsheetPointer(null);
                    setSpreadsheetInfo(null);
                    setSchoolData(EMPTY_DATA);
                  }}
                  onLogout={handleLogout}
                />
              )}
            </>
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
