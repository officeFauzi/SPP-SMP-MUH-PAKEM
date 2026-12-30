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
import {
  APPS_SCRIPT_STORAGE_KEY,
  appsScriptAppendRows,
  appsScriptDeleteRows,
  appsScriptSaveSettings,
  appsScriptUpdateRow,
  fetchAppsScriptData,
} from './lib/appsScriptService';
import {
  gasAppendRows,
  gasDeleteRows,
  gasReadAll,
  gasSaveSettings,
  gasUpdateRow,
  isGasEnvironment,
} from './lib/gasBridge';
import { CUSTOM_LOGO_STORAGE_KEY, downloadBackupJson } from './lib/localStore';
import {
  downloadCsv,
  formatRupiah,
  getDefaultAcademicYear,
  getTodayISO,
  normalizeSheetDate,
} from './utils/format';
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
    logoUrl: '',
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

  // Zero-popup alternative connection via Google Apps Script Web App URL
  // Also supports auto-connect links like: https://app-anda.vercel.app/?script=https://script.google.com/macros/s/.../exec
  const [appsScriptUrl, setAppsScriptUrl] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('script')?.trim();
      if (
        fromUrl &&
        /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec/.test(
          fromUrl
        )
      ) {
        localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, fromUrl);
        params.delete('script');
        const nextQuery = params.toString();
        const nextPath = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextPath);
        return fromUrl;
      }
      return localStorage.getItem(APPS_SCRIPT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const isGasDirect = isGasEnvironment();
  const [isConnectingScript, setIsConnectingScript] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const connectionMode: 'oauth' | 'apps_script' | 'gas_direct' = isGasDirect
    ? 'gas_direct'
    : appsScriptUrl
      ? 'apps_script'
      : 'oauth';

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

  const handleUpdateLocalLogo = useCallback(
    (dataUrl: string | null) => {
      setCustomLogo(dataUrl);
      try {
        if (dataUrl) localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
        else localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
      } catch {
        // ignore storage quota errors
      }
      showToast('success', dataUrl ? 'Logo sekolah berhasil diperbarui.' : 'Logo sekolah dihapus.');
    },
    [showToast]
  );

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

  const saveAppsScriptUrl = (url: string | null) => {
    setAppsScriptUrl(url);
    try {
      if (url) localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, url);
      else localStorage.removeItem(APPS_SCRIPT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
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

  // Load native Google Apps Script OR saved Apps Script URL session automatically (no pop-up required)
  useEffect(() => {
    let active = true;
    if (isGasDirect) {
      setIsCheckingAuth(true);
      setIsLoadingData(true);
      gasReadAll()
        .then((res) => {
          if (!active) return;
          setSpreadsheetInfo(res.info);
          setSchoolData(res.data);
          setNeedsAuth(false);
          setSheetError(null);
        })
        .catch((err) => {
          if (!active) return;
          setSheetError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat data dari Google Sheets.'
          );
          setNeedsAuth(false);
        })
        .finally(() => {
          if (!active) return;
          setIsLoadingData(false);
          setIsCheckingAuth(false);
        });
      return () => {
        active = false;
      };
    }

    if (appsScriptUrl) {
      setIsCheckingAuth(true);
      setIsLoadingData(true);
      fetchAppsScriptData(appsScriptUrl)
        .then((res) => {
          if (!active) return;
          setSpreadsheetInfo(res.info);
          setSchoolData(res.data);
          setNeedsAuth(false);
          setSheetError(null);
        })
        .catch((err) => {
          if (!active) return;
          setScriptError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat data dari Google Apps Script.'
          );
          setNeedsAuth(true);
        })
        .finally(() => {
          if (!active) return;
          setIsLoadingData(false);
          setIsCheckingAuth(false);
        });
      return () => {
        active = false;
      };
    }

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
    return () => {
      active = false;
      unsubscribe();
    };
  }, [appsScriptUrl, isGasDirect]);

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
    if (
      connectionMode === 'oauth' &&
      !needsAuth &&
      token &&
      spreadsheetId &&
      !spreadsheetInfo &&
      !isLoadingData
    ) {
      loadSheetData(spreadsheetId, token);
    }
  }, [
    connectionMode,
    needsAuth,
    token,
    spreadsheetId,
    spreadsheetInfo,
    isLoadingData,
    loadSheetData,
  ]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setScriptError(null);
    try {
      const result = await googleSignIn();
      saveAppsScriptUrl(null);
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      if (spreadsheetId) {
        await loadSheetData(spreadsheetId, result.accessToken);
      }
    } catch (err: unknown) {
      const authErr = err as { code?: string; message?: string };
      const code = authErr?.code ?? '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          `Domain "${host}" belum diizinkan untuk login Google (auth/unauthorized-domain). Tambahkan "${host}" di Firebase Console → Authentication → Settings → Authorized domains, ATAU pakai opsi "Sambung Tanpa Pop-up (Apps Script)" di bawah.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'Pop-up login diblokir browser (auth/popup-blocked). Izinkan pop-up untuk situs ini, atau pakai opsi "Sambung Tanpa Pop-up (Apps Script)" di bawah.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthNotice(
          'Jendela masuk Google ditutup sebelum selesai (auth/popup-closed-by-user). Silakan klik tombol Sign in with Google lagi.'
        );
      } else if (code === 'auth/cancelled-popup-request') {
        setAuthNotice(
          'Permintaan login sebelumnya masih terbuka atau dibatalkan (auth/cancelled-popup-request). Silakan klik sekali lagi.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthNotice(
          'Metode masuk Google belum diaktifkan di Firebase Console → Authentication → Sign-in method (auth/operation-not-allowed).'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice(
          'Koneksi internet terganggu saat menghubungi layanan Google (auth/network-request-failed). Periksa jaringan Anda lalu coba lagi.'
        );
      } else if (code) {
        setAuthNotice(
          `Gagal masuk dengan Google (${code}). ${authErr?.message ?? 'Silakan coba lagi atau gunakan koneksi Apps Script di bawah.'}`
        );
      } else {
        setAuthNotice(
          authErr?.message ||
            'Gagal masuk dengan Google. Pastikan domain sudah diizinkan, atau gunakan opsi "Sambung Tanpa Pop-up (Apps Script)" di bawah.'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConnectAppsScript = async (url: string) => {
    setIsConnectingScript(true);
    setScriptError(null);
    setAuthNotice(null);
    try {
      const res = await fetchAppsScriptData(url);
      saveAppsScriptUrl(url);
      setSpreadsheetInfo(res.info);
      setSchoolData(res.data);
      setNeedsAuth(false);
      setSheetError(null);
      showToast('success', `Terhubung ke "${res.info.title}" lewat Apps Script.`);
    } catch (err) {
      setScriptError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke URL Google Apps Script.'
      );
    } finally {
      setIsConnectingScript(false);
    }
  };

  const handleLogout = async () => {
    if (connectionMode === 'apps_script') {
      saveAppsScriptUrl(null);
      setSpreadsheetInfo(null);
      setSchoolData(EMPTY_DATA);
      setNeedsAuth(true);
      setScriptError(null);
      return;
    }
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setSpreadsheetInfo(null);
    setSchoolData(EMPTY_DATA);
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
    if (connectionMode === 'gas_direct') {
      setIsLoadingData(true);
      setSheetError(null);
      try {
        const res = await gasReadAll();
        setSpreadsheetInfo(res.info);
        setSchoolData(res.data);
        showToast('success', 'Data diperbarui dari Google Sheets.');
      } catch (err) {
        handleApiError(err);
      } finally {
        setIsLoadingData(false);
      }
      return;
    }
    if (connectionMode === 'apps_script' && appsScriptUrl) {
      setIsLoadingData(true);
      setSheetError(null);
      try {
        const res = await fetchAppsScriptData(appsScriptUrl);
        setSpreadsheetInfo(res.info);
        setSchoolData(res.data);
        showToast('success', 'Data diperbarui dari Google Sheets.');
      } catch (err) {
        handleApiError(err);
      } finally {
        setIsLoadingData(false);
      }
      return;
    }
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
    if (connectionMode === 'oauth') {
      const activeToken = getAccessToken() || token;
      if (!activeToken || !spreadsheetId) return;
    } else if (connectionMode === 'apps_script' && !appsScriptUrl) return;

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
          if (connectionMode === 'gas_direct') {
            let latest = null;
            if (sppRows.length > 0) {
              latest = await gasAppendRows(
                TAB_SPP,
                sppRows.map((p) => [
                  p.idTransaksi,
                  normalizeSheetDate(p.tanggalBayar),
                  p.nis,
                  p.namaSiswa,
                  p.kelas,
                  p.bulan,
                  p.tahunAjaran,
                  p.nominal,
                  p.metode,
                  p.petugas,
                  p.catatan,
                ])
              );
            }
            if (activityRows.length > 0) {
              latest = await gasAppendRows(
                TAB_ACTIVITY_PAYMENTS,
                activityRows.map((p) => [
                  p.idTransaksi,
                  normalizeSheetDate(p.tanggalBayar),
                  p.nis,
                  p.namaSiswa,
                  p.kelas,
                  p.idKegiatan,
                  p.namaKegiatan,
                  p.nominal,
                  p.metode,
                  p.petugas,
                  p.catatan,
                ])
              );
            }
            if (latest) {
              setSpreadsheetInfo(latest.info);
              setSchoolData(latest.data);
            }
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            let latest = null;
            if (sppRows.length > 0) {
              latest = await appsScriptAppendRows(
                appsScriptUrl,
                TAB_SPP,
                sppRows.map((p) => [
                  p.idTransaksi,
                  normalizeSheetDate(p.tanggalBayar),
                  p.nis,
                  p.namaSiswa,
                  p.kelas,
                  p.bulan,
                  p.tahunAjaran,
                  p.nominal,
                  p.metode,
                  p.petugas,
                  p.catatan,
                ])
              );
            }
            if (activityRows.length > 0) {
              latest = await appsScriptAppendRows(
                appsScriptUrl,
                TAB_ACTIVITY_PAYMENTS,
                activityRows.map((p) => [
                  p.idTransaksi,
                  normalizeSheetDate(p.tanggalBayar),
                  p.nis,
                  p.namaSiswa,
                  p.kelas,
                  p.idKegiatan,
                  p.namaKegiatan,
                  p.nominal,
                  p.metode,
                  p.petugas,
                  p.catatan,
                ])
              );
            }
            if (latest) {
              setSpreadsheetInfo(latest.info);
              setSchoolData(latest.data);
            }
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
            if (sppRows.length > 0) {
              await appendSppPayments(spreadsheetId, sppRows, activeToken);
            }
            for (const row of activityRows) {
              await appendActivityPayment(spreadsheetId, row, activeToken);
            }
            await loadSheetData(spreadsheetId, activeToken);
          }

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
    const totalCount = tx.sppRows.length + tx.activityRows.length;
    if (totalCount === 0) return;

    setConfirmState({
      open: true,
      title: `Hapus kuitansi ${tx.groupId}?`,
      description: `${totalCount} baris transaksi (${tx.sppRows.length} SPP, ${tx.activityRows.length} kegiatan) akan dihapus permanen dari Google Sheets.`,
      details: [
        { label: 'Siswa', value: `${tx.namaSiswa} (${tx.kelas})` },
        { label: 'Jenis', value: tx.jenis },
        { label: 'Total', value: formatRupiah(tx.total) },
      ],
      confirmLabel: 'Hapus Kuitansi',
      variant: 'danger',
      onConfirm: async () => {
        try {
          if (connectionMode === 'gas_direct') {
            const deletions = [
              ...tx.sppRows.map((r) => ({ tab: TAB_SPP, rowIndex: r.rowIndex })),
              ...tx.activityRows.map((r) => ({
                tab: TAB_ACTIVITY_PAYMENTS,
                rowIndex: r.rowIndex,
              })),
            ];
            const res = await gasDeleteRows(deletions);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const deletions = [
              ...tx.sppRows.map((r) => ({ tab: TAB_SPP, rowIndex: r.rowIndex })),
              ...tx.activityRows.map((r) => ({
                tab: TAB_ACTIVITY_PAYMENTS,
                rowIndex: r.rowIndex,
              })),
            ];
            const res = await appsScriptDeleteRows(appsScriptUrl, deletions);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
            const deletions: { sheetId: number; rowIndex: number }[] = [];
            const sppSheetId = sheetIdMap[TAB_SPP];
            const actSheetId = sheetIdMap[TAB_ACTIVITY_PAYMENTS];
            if (sppSheetId !== undefined) {
              tx.sppRows.forEach((r) =>
                deletions.push({ sheetId: sppSheetId, rowIndex: r.rowIndex })
              );
            }
            if (actSheetId !== undefined) {
              tx.activityRows.forEach((r) =>
                deletions.push({ sheetId: actSheetId, rowIndex: r.rowIndex })
              );
            }
            if (deletions.length === 0) return;
            await deleteMultipleSheetRows(spreadsheetId, deletions, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
          showToast('success', `Kuitansi ${tx.groupId} berhasil dihapus.`);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleSaveSettings = (next: SchoolSettings) => {
    setConfirmState({
      open: true,
      title: 'Perbarui pengaturan sekolah di Google Sheets?',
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
          if (connectionMode === 'gas_direct') {
            const res = await gasSaveSettings(next);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const res = await appsScriptSaveSettings(appsScriptUrl, next);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
            await saveSchoolSettings(spreadsheetId, next, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
          showToast('success', 'Pengaturan berhasil disimpan ke Google Sheets.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleAddStudents = (students: Omit<StudentRecord, 'rowIndex'>[]) => {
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
          if (connectionMode === 'gas_direct') {
            const res = await gasAppendRows(
              TAB_STUDENTS,
              students.map((s) => [
                s.nis,
                s.namaLengkap,
                s.kelas,
                s.namaWali,
                s.noHpWali,
                s.nominalSpp,
                s.status,
              ])
            );
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const res = await appsScriptAppendRows(
              appsScriptUrl,
              TAB_STUDENTS,
              students.map((s) => [
                s.nis,
                s.namaLengkap,
                s.kelas,
                s.namaWali,
                s.noHpWali,
                s.nominalSpp,
                s.status,
              ])
            );
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
            await appendStudents(spreadsheetId, students, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
          showToast('success', `${students.length} data siswa berhasil disimpan.`);
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleUpdateStudent = (student: StudentRecord) => {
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
          if (connectionMode === 'gas_direct') {
            const res = await gasUpdateRow(TAB_STUDENTS, student.rowIndex, [
              student.nis,
              student.namaLengkap,
              student.kelas,
              student.namaWali,
              student.noHpWali,
              student.nominalSpp,
              student.status,
            ]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const res = await appsScriptUpdateRow(
              appsScriptUrl,
              TAB_STUDENTS,
              student.rowIndex,
              [
                student.nis,
                student.namaLengkap,
                student.kelas,
                student.namaWali,
                student.noHpWali,
                student.nominalSpp,
                student.status,
              ]
            );
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
            await updateStudent(spreadsheetId, student, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
          showToast('success', 'Data siswa berhasil diperbarui.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleDeleteStudent = (student: StudentRecord) => {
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
          if (connectionMode === 'gas_direct') {
            const res = await gasDeleteRows([
              { tab: TAB_STUDENTS, rowIndex: student.rowIndex },
            ]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const res = await appsScriptDeleteRows(appsScriptUrl, [
              { tab: TAB_STUDENTS, rowIndex: student.rowIndex },
            ]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            const sheetId = sheetIdMap[TAB_STUDENTS];
            if (!activeToken || !spreadsheetId || sheetId === undefined) return;
            await deleteSheetRow(spreadsheetId, sheetId, student.rowIndex, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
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
          if (connectionMode === 'gas_direct') {
            const row = [
              activity.idKegiatan,
              activity.namaKegiatan,
              activity.kategori,
              activity.nominal,
              normalizeSheetDate(activity.batasBayar),
              activity.targetKelas,
              activity.keterangan,
            ];
            const res = existingRow
              ? await gasUpdateRow(TAB_ACTIVITIES, existingRow.rowIndex, row)
              : await gasAppendRows(TAB_ACTIVITIES, [row]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const row = [
              activity.idKegiatan,
              activity.namaKegiatan,
              activity.kategori,
              activity.nominal,
              normalizeSheetDate(activity.batasBayar),
              activity.targetKelas,
              activity.keterangan,
            ];
            const res = existingRow
              ? await appsScriptUpdateRow(
                  appsScriptUrl,
                  TAB_ACTIVITIES,
                  existingRow.rowIndex,
                  row
                )
              : await appsScriptAppendRows(appsScriptUrl, TAB_ACTIVITIES, [row]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            if (!activeToken || !spreadsheetId) return;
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
          }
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
          if (connectionMode === 'gas_direct') {
            const res = await gasDeleteRows([
              { tab: TAB_ACTIVITIES, rowIndex: activity.rowIndex },
            ]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else if (connectionMode === 'apps_script' && appsScriptUrl) {
            const res = await appsScriptDeleteRows(appsScriptUrl, [
              { tab: TAB_ACTIVITIES, rowIndex: activity.rowIndex },
            ]);
            setSpreadsheetInfo(res.info);
            setSchoolData(res.data);
          } else {
            const activeToken = getAccessToken() || token;
            const sheetId = sheetIdMap[TAB_ACTIVITIES];
            if (!activeToken || !spreadsheetId || sheetId === undefined) return;
            await deleteSheetRow(spreadsheetId, sheetId, activity.rowIndex, activeToken);
            await loadSheetData(spreadsheetId, activeToken);
          }
          showToast('success', 'Jenis kegiatan berhasil dihapus.');
        } catch (err) {
          handleApiError(err);
        }
      },
    });
  };

  const handleDownloadBackup = () => {
    downloadBackupJson(schoolData, customLogo);
    showToast('success', 'File backup (.json) berhasil diunduh.');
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

  const openPayments = (subTab: PaymentSubTab = 'kasir', nis?: string) => {
    setActiveTab('pembayaran');
    setPaymentPrefill({ id: Date.now(), subTab, nis });
  };

  // --- Gate Screens ---

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#334155]">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#1D4ED8]" />
        <span>Memeriksa koneksi Google Sheets...</span>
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
        onConnectAppsScript={handleConnectAppsScript}
        isConnectingScript={isConnectingScript}
        scriptError={scriptError}
      />
    );
  }

  if (
    connectionMode === 'oauth' &&
    (!spreadsheetId || (!spreadsheetInfo && !isLoadingData))
  ) {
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
                {spreadsheetInfo?.title || 'Google Sheets'}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              {connectionMode === 'gas_direct'
                ? 'Terhubung Langsung'
                : connectionMode === 'apps_script'
                  ? 'Mode Apps Script'
                  : user?.email}
            </p>
          </div>
          {connectionMode !== 'gas_direct' && (
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-white/75 text-xs font-medium text-[#334155] transition-colors hover:bg-white hover:text-[#0F2952]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{connectionMode === 'apps_script' ? 'Putuskan' : 'Keluar'}</span>
            </button>
          )}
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
            {connectionMode !== 'gas_direct' && (
              <div className="border-t border-blue-100/80 p-4">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white/85 text-xs font-medium text-[#334155]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{connectionMode === 'apps_script' ? 'Putuskan' : 'Keluar'}</span>
                </button>
              </div>
            )}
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
                  defaultPetugas={
                    user?.displayName || schoolData.settings.namaBendahara || ''
                  }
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
                  connectionMode={connectionMode}
                  appsScriptUrl={appsScriptUrl}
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
                  onDownloadBackup={handleDownloadBackup}
                  onExportStudentsCsv={handleExportStudentsCsv}
                  onExportTransactionsCsv={handleExportTransactionsCsv}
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
