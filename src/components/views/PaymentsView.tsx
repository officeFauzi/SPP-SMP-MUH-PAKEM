import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Check,
  Printer,
  Trash2,
  Pencil,
  X,
  ShoppingBag,
  CalendarCheck,
  ClipboardList,
  ReceiptText,
} from 'lucide-react';
import {
  ActivityPaymentRecord,
  ActivityTypeRecord,
  GroupedTransaction,
  PaymentMethod,
  ReceiptData,
  SchoolData,
  SppPaymentRecord,
  StudentRecord,
} from '../../types';
import {
  ACADEMIC_MONTHS,
  ACTIVITY_CATEGORIES,
  PAYMENT_METHODS,
  SHORT_MONTHS,
  formatDateIndo,
  formatRupiah,
  generateTxId,
  getTodayISO,
  groupPaymentsIntoReceipts,
  groupedTxToReceipt,
} from '../../utils/format';

export type PaymentSubTab = 'kasir' | 'matriks' | 'kegiatan' | 'riwayat';

interface PrefillRequest {
  id: number;
  subTab: PaymentSubTab;
  nis?: string;
  month?: string;
  activityId?: string;
}

interface PaymentsViewProps {
  data: SchoolData;
  defaultPetugas: string;
  prefill?: PrefillRequest | null;
  onSubmitUnifiedPayment: (
    sppRows: Omit<SppPaymentRecord, 'rowIndex'>[],
    activityRows: Omit<ActivityPaymentRecord, 'rowIndex'>[],
    receipt: ReceiptData
  ) => void;
  onDeleteGroupedTx: (tx: GroupedTransaction) => void;
  onSaveActivity: (
    activity: Omit<ActivityTypeRecord, 'rowIndex'>,
    existingRow?: ActivityTypeRecord
  ) => void;
  onDeleteActivity: (activity: ActivityTypeRecord) => void;
  onViewReceipt: (receipt: ReceiptData) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  data,
  defaultPetugas,
  prefill,
  onSubmitUnifiedPayment,
  onDeleteGroupedTx,
  onSaveActivity,
  onDeleteActivity,
  onViewReceipt,
}) => {
  const [subTab, setSubTab] = useState<PaymentSubTab>('kasir');
  const [tahunAjaran, setTahunAjaran] = useState(data.settings.tahunAjaran);
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('Semua');
  const [riwayatFilter, setRiwayatFilter] = useState<'Semua' | 'Gabungan' | 'SPP' | 'Kegiatan'>('Semua');

  // --- Unified Cashier State ---
  const [selectedNis, setSelectedNis] = useState<string>('');
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [sppNominalInput, setSppNominalInput] = useState<string>('');
  const [selectedActivities, setSelectedActivities] = useState<Record<string, { checked: boolean; amount: string }>>({});
  const [tanggalBayar, setTanggalBayar] = useState(getTodayISO());
  const [metode, setMetode] = useState<PaymentMethod>('Tunai');
  const [petugas, setPetugas] = useState(data.settings.namaBendahara || defaultPetugas);
  const [catatan, setCatatan] = useState('');

  // --- Activity Type CRUD Modal ---
  const [actModalOpen, setActModalOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<ActivityTypeRecord | null>(null);
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [kategori, setKategori] = useState<string>(ACTIVITY_CATEGORIES[0]);
  const [nominalAct, setNominalAct] = useState('');
  const [batasBayar, setBatasBayar] = useState('');
  const [targetKelas, setTargetKelas] = useState('Semua Kelas');
  const [keteranganAct, setKeteranganAct] = useState('');

  // --- Activity Student Tracker Modal ---
  const [trackActivityId, setTrackActivityId] = useState<string | null>(null);

  useEffect(() => {
    setTahunAjaran(data.settings.tahunAjaran);
  }, [data.settings.tahunAjaran]);

  // Keep selectedNis valid
  useEffect(() => {
    if (!selectedNis && data.students.length > 0) {
      const first = data.students.find((s) => s.status === 'Aktif') ?? data.students[0];
      setSelectedNis(first.nis);
      setSppNominalInput(String(first.nominalSpp || data.settings.nominalSppDefault));
    }
  }, [data.students, selectedNis, data.settings.nominalSppDefault]);

  // Apply external prefill requests (from Dashboard / Matriks / Activity tracker)
  useEffect(() => {
    if (!prefill) return;
    setSubTab(prefill.subTab);
    if (prefill.nis) {
      const student = data.students.find((s) => s.nis === prefill.nis);
      if (student) {
        setSelectedNis(student.nis);
        setSppNominalInput(String(student.nominalSpp || data.settings.nominalSppDefault));
      }
    }
    if (prefill.month) {
      setSelectedMonths([prefill.month]);
      setSelectedActivities({});
    }
    if (prefill.activityId) {
      const act = data.activities.find((a) => a.idKegiatan === prefill.activityId);
      if (act && prefill.nis) {
        const paid = data.activityPayments
          .filter((p) => p.idKegiatan === act.idKegiatan && p.nis === prefill.nis)
          .reduce((sum, p) => sum + p.nominal, 0);
        const rem = Math.max(act.nominal - paid, 0);
        setSelectedMonths([]);
        setSelectedActivities({
          [act.idKegiatan]: {
            checked: true,
            amount: String(rem > 0 ? rem : act.nominal),
          },
        });
      }
    }
  }, [prefill?.id]);

  const kelasOptions = useMemo(() => {
    const set = new Set<string>();
    data.students.forEach((s) => {
      if (s.kelas) set.add(s.kelas);
    });
    return ['Semua', ...Array.from(set).sort()];
  }, [data.students]);

  const sppPaymentMap = useMemo(() => {
    const map = new Map<string, SppPaymentRecord>();
    data.sppPayments.forEach((p) => {
      if (!p.tahunAjaran || p.tahunAjaran === tahunAjaran) {
        map.set(`${p.nis}__${p.bulan}`, p);
      }
    });
    return map;
  }, [data.sppPayments, tahunAjaran]);

  const paidByActivityAndStudent = useMemo(() => {
    const map = new Map<string, number>();
    data.activityPayments.forEach((p) => {
      const key = `${p.idKegiatan}__${p.nis}`;
      map.set(key, (map.get(key) ?? 0) + p.nominal);
    });
    return map;
  }, [data.activityPayments]);

  const groupedTransactions = useMemo(
    () => groupPaymentsIntoReceipts(data.sppPayments, data.activityPayments),
    [data.sppPayments, data.activityPayments]
  );

  // Map from spp rowIndex to its grouped receipt (so clicking checkmark in matrix opens combined receipt if applicable!)
  const receiptBySppRow = useMemo(() => {
    const map = new Map<number, ReceiptData>();
    groupedTransactions.forEach((gt) => {
      const r = groupedTxToReceipt(gt);
      gt.sppRows.forEach((row) => map.set(row.rowIndex, r));
    });
    return map;
  }, [groupedTransactions]);

  const activeStudent: StudentRecord | undefined = useMemo(
    () => data.students.find((s) => s.nis === selectedNis),
    [data.students, selectedNis]
  );

  const cashierStudentMatches = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return data.students.filter((s) => {
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
      );
    });
  }, [data.students, studentQuery]);

  const eligibleActivitiesForStudent = useMemo(() => {
    if (!activeStudent) return [];
    return data.activities
      .filter(
        (act) =>
          act.targetKelas === 'Semua Kelas' ||
          act.targetKelas
            .split(',')
            .map((x) => x.trim().toLowerCase())
            .includes(activeStudent.kelas.toLowerCase())
      )
      .map((act) => {
        const paid =
          paidByActivityAndStudent.get(`${act.idKegiatan}__${activeStudent.nis}`) ?? 0;
        const remaining = Math.max(act.nominal - paid, 0);
        return { activity: act, paid, remaining };
      });
  }, [activeStudent, data.activities, paidByActivityAndStudent]);

  const handleSelectStudent = (student: StudentRecord) => {
    setSelectedNis(student.nis);
    setSppNominalInput(String(student.nominalSpp || data.settings.nominalSppDefault));
    setSelectedMonths([]);
    setSelectedActivities({});
  };

  const toggleMonth = (month: string) => {
    if (!activeStudent || sppPaymentMap.has(`${activeStudent.nis}__${month}`)) return;
    setSelectedMonths((prev) =>
      prev.includes(month) ? prev.filter((m) => m !== month) : [...prev, month]
    );
  };

  const selectUnpaidMonths = (limit?: number) => {
    if (!activeStudent) return;
    const unpaid = ACADEMIC_MONTHS.filter(
      (m) => !sppPaymentMap.has(`${activeStudent.nis}__${m}`)
    );
    setSelectedMonths(limit ? unpaid.slice(0, limit) : unpaid);
  };

  const toggleActivityItem = (activityId: string, defaultAmount: number) => {
    setSelectedActivities((prev) => {
      const existing = prev[activityId];
      if (existing?.checked) {
        const copy = { ...prev };
        delete copy[activityId];
        return copy;
      }
      return {
        ...prev,
        [activityId]: {
          checked: true,
          amount: existing?.amount || String(defaultAmount),
        },
      };
    });
  };

  const updateActivityAmount = (activityId: string, amount: string) => {
    setSelectedActivities((prev) => ({
      ...prev,
      [activityId]: {
        checked: true,
        amount,
      },
    }));
  };

  // Cart Calculations
  const sppPerMonth = Number.parseInt(sppNominalInput.replace(/[^\d]/g, ''), 10) || 0;
  const sortedSelectedMonths = ACADEMIC_MONTHS.filter((m) =>
    selectedMonths.includes(m)
  );
  const sppSubtotal = sortedSelectedMonths.length * sppPerMonth;

  const chosenActivityEntries = eligibleActivitiesForStudent
    .filter((item) => selectedActivities[item.activity.idKegiatan]?.checked)
    .map((item) => {
      const raw = selectedActivities[item.activity.idKegiatan]?.amount ?? '';
      const nominal = Number.parseInt(raw.replace(/[^\d]/g, ''), 10) || 0;
      return { ...item, payAmount: nominal };
    })
    .filter((item) => item.payAmount > 0);

  const activitySubtotal = chosenActivityEntries.reduce(
    (sum, item) => sum + item.payAmount,
    0
  );
  const grandTotal = sppSubtotal + activitySubtotal;
  const totalSelectedCount = sortedSelectedMonths.length + chosenActivityEntries.length;

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || totalSelectedCount === 0 || grandTotal <= 0) return;

    const groupId = generateTxId('BYR');
    const isCombined =
      sortedSelectedMonths.length > 0 && chosenActivityEntries.length > 0;

    const sppRows: Omit<SppPaymentRecord, 'rowIndex'>[] = sortedSelectedMonths.map(
      (bulan, idx) => ({
        idTransaksi:
          !isCombined && sortedSelectedMonths.length === 1 && chosenActivityEntries.length === 0
            ? groupId
            : `${groupId}-S${idx + 1}`,
        tanggalBayar,
        nis: activeStudent.nis,
        namaSiswa: activeStudent.namaLengkap,
        kelas: activeStudent.kelas,
        bulan,
        tahunAjaran,
        nominal: sppPerMonth,
        metode,
        petugas: petugas.trim(),
        catatan: catatan.trim(),
      })
    );

    const activityRows: Omit<ActivityPaymentRecord, 'rowIndex'>[] =
      chosenActivityEntries.map((entry, idx) => ({
        idTransaksi:
          !isCombined && chosenActivityEntries.length === 1 && sortedSelectedMonths.length === 0
            ? groupId
            : `${groupId}-K${idx + 1}`,
        tanggalBayar,
        nis: activeStudent.nis,
        namaSiswa: activeStudent.namaLengkap,
        kelas: activeStudent.kelas,
        idKegiatan: entry.activity.idKegiatan,
        namaKegiatan: entry.activity.namaKegiatan,
        nominal: entry.payAmount,
        metode,
        petugas: petugas.trim(),
        catatan: catatan.trim(),
      }));

    const receipt: ReceiptData = {
      jenis: isCombined
        ? 'Gabungan'
        : sppRows.length > 0
          ? 'SPP'
          : 'Kegiatan',
      idTransaksi: groupId,
      tanggalBayar,
      nis: activeStudent.nis,
      namaSiswa: activeStudent.namaLengkap,
      kelas: activeStudent.kelas,
      metode,
      petugas: petugas.trim(),
      catatan: catatan.trim(),
      items: [
        ...sortedSelectedMonths.map((bulan) => ({
          kategori: 'SPP' as const,
          label: `SPP Bulan ${bulan} (${tahunAjaran})`,
          nominal: sppPerMonth,
        })),
        ...chosenActivityEntries.map((entry) => ({
          kategori: 'Kegiatan' as const,
          label: `${entry.activity.namaKegiatan} (${entry.activity.kategori})`,
          nominal: entry.payAmount,
        })),
      ],
      total: grandTotal,
    };

    setSelectedMonths([]);
    setSelectedActivities({});
    setCatatan('');
    onSubmitUnifiedPayment(sppRows, activityRows, receipt);
  };

  // --- Filtered lists for Matrix / Activities / History ---
  const filteredMatrixStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.students.filter((s) => {
      if (filterKelas !== 'Semua' && s.kelas !== filterKelas) return false;
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
      );
    });
  }, [data.students, filterKelas, search]);

  const activitySummaries = useMemo(() => {
    return data.activities.map((act) => {
      const eligibleStudents = data.students.filter(
        (s) =>
          s.status === 'Aktif' &&
          (act.targetKelas === 'Semua Kelas' ||
            act.targetKelas
              .split(',')
              .map((x) => x.trim().toLowerCase())
              .includes(s.kelas.toLowerCase()))
      );
      const totalTarget = eligibleStudents.length * act.nominal;
      const totalCollected = data.activityPayments
        .filter((p) => p.idKegiatan === act.idKegiatan)
        .reduce((sum, p) => sum + p.nominal, 0);
      const lunasCount = eligibleStudents.filter(
        (s) =>
          (paidByActivityAndStudent.get(`${act.idKegiatan}__${s.nis}`) ?? 0) >=
          act.nominal
      ).length;
      const sebagianCount = eligibleStudents.filter((s) => {
        const paid =
          paidByActivityAndStudent.get(`${act.idKegiatan}__${s.nis}`) ?? 0;
        return paid > 0 && paid < act.nominal;
      }).length;
      const pct =
        totalTarget > 0
          ? Math.min(Math.round((totalCollected / totalTarget) * 100), 100)
          : 0;
      return {
        activity: act,
        eligibleStudents,
        totalTarget,
        totalCollected,
        lunasCount,
        sebagianCount,
        pct,
      };
    });
  }, [data.activities, data.students, data.activityPayments, paidByActivityAndStudent]);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupedTransactions.filter((tx) => {
      if (riwayatFilter !== 'Semua' && tx.jenis !== riwayatFilter) return false;
      if (filterKelas !== 'Semua' && tx.kelas !== filterKelas) return false;
      if (!q) return true;
      return (
        tx.namaSiswa.toLowerCase().includes(q) ||
        tx.nis.toLowerCase().includes(q) ||
        tx.groupId.toLowerCase().includes(q) ||
        tx.items.some((i) => i.label.toLowerCase().includes(q))
      );
    });
  }, [groupedTransactions, riwayatFilter, filterKelas, search]);

  const openActModal = (act?: ActivityTypeRecord) => {
    if (act) {
      setEditingAct(act);
      setNamaKegiatan(act.namaKegiatan);
      setKategori(act.kategori);
      setNominalAct(String(act.nominal));
      setBatasBayar(act.batasBayar);
      setTargetKelas(act.targetKelas);
      setKeteranganAct(act.keterangan);
    } else {
      setEditingAct(null);
      setNamaKegiatan('');
      setKategori(ACTIVITY_CATEGORIES[0]);
      setNominalAct('');
      setBatasBayar('');
      setTargetKelas('Semua Kelas');
      setKeteranganAct('');
    }
    setActModalOpen(true);
  };

  const handleSaveAct = (e: React.FormEvent) => {
    e.preventDefault();
    const nominal = Number.parseInt(nominalAct.replace(/[^\d]/g, ''), 10) || 0;
    const payload: Omit<ActivityTypeRecord, 'rowIndex'> = {
      idKegiatan: editingAct?.idKegiatan ?? generateTxId('ACT'),
      namaKegiatan: namaKegiatan.trim(),
      kategori,
      nominal,
      batasBayar,
      targetKelas: targetKelas.trim() || 'Semua Kelas',
      keterangan: keteranganAct.trim(),
    };
    setActModalOpen(false);
    onSaveActivity(payload, editingAct ?? undefined);
  };

  const trackedSummary = activitySummaries.find(
    (x) => x.activity.idKegiatan === trackActivityId
  );

  const kelasActivityOptions = ['Semua Kelas', ...kelasOptions.filter((k) => k !== 'Semua')];

  return (
    <div className="space-y-5">
      {/* Sub-navigation Segmented Glass Bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="glass-panel inline-flex flex-wrap gap-1 self-start rounded-xl p-1">
          {[
            { id: 'kasir', label: 'Kasir Pembayaran', icon: ShoppingBag },
            { id: 'matriks', label: 'Matriks SPP', icon: CalendarCheck },
            { id: 'kegiatan', label: `Kegiatan (${data.activities.length})`, icon: ClipboardList },
            { id: 'riwayat', label: `Riwayat (${groupedTransactions.length})`, icon: ReceiptText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as PaymentSubTab)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-sm'
                    : 'text-[#334155] hover:bg-blue-50/70 hover:text-[#1D4ED8]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {subTab === 'kegiatan' && (
          <button
            type="button"
            onClick={() => openActModal()}
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Jenis Kegiatan</span>
          </button>
        )}
      </div>

      {/* ================= TAB 1: KASIR PEMBAYARAN TERPADU ================= */}
      {subTab === 'kasir' && (
        data.students.length === 0 ? (
          <div className="glass-panel rounded-2xl px-6 py-14 text-center">
            <p className="text-base font-semibold text-[#0F172A]">
              Belum ada data siswa terdaftar
            </p>
            <p className="mt-1.5 text-sm text-[#475569]">
              Tambahkan data siswa terlebih dahulu di menu <strong>Data Siswa</strong> untuk mulai menerima pembayaran SPP &amp; uang kegiatan.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="grid gap-6 lg:grid-cols-12">
            {/* Left Selection Area */}
            <div className="space-y-5 lg:col-span-7">
              {/* Step 1: Pilih Siswa */}
              <section className="glass-panel rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F2952]">
                    1. Pilih Siswa
                  </h2>
                  <span className="text-xs text-[#64748B] font-mono tabular-nums">
                    TA {tahunAjaran}
                  </span>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Filter nama / NIS / kelas..."
                      className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 pl-9 pr-3 text-sm outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                    />
                  </div>
                  <select
                    value={selectedNis}
                    onChange={(e) => {
                      const s = data.students.find((x) => x.nis === e.target.value);
                      if (s) handleSelectStudent(s);
                    }}
                    className="h-10 w-full rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm font-medium text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                  >
                    {cashierStudentMatches.map((s) => (
                      <option key={`${s.nis}-${s.rowIndex}`} value={s.nis}>
                        {s.namaLengkap} · {s.nis} ({s.kelas})
                      </option>
                    ))}
                  </select>
                </div>

                {activeStudent && (
                  <div className="glass-subtle mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
                    <div>
                      <span className="font-semibold text-[#0F2952] text-sm">
                        {activeStudent.namaLengkap}
                      </span>
                      <div className="mt-0.5 text-[#475569] tabular-nums">
                        NIS {activeStudent.nis} · Kelas {activeStudent.kelas}
                        {activeStudent.namaWali ? ` · Wali: ${activeStudent.namaWali}` : ''}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="block text-[#64748B]">Tarif SPP</span>
                      <span className="font-mono font-semibold text-[#1D4ED8]">
                        {formatRupiah(activeStudent.nominalSpp)}/bln
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {/* Step 2: Pilih Bulan SPP */}
              <section className="glass-panel rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0F2952]">
                      2. Pembayaran SPP Bulanan
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Klik bulan yang akan dibayar (bisa lebih dari satu)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => selectUnpaidMonths(1)}
                      className="rounded-lg border border-blue-200 bg-white/80 px-2.5 py-1 font-medium text-[#1D4ED8] hover:bg-blue-50"
                    >
                      +1 Bulan
                    </button>
                    <button
                      type="button"
                      onClick={() => selectUnpaidMonths()}
                      className="rounded-lg border border-blue-200 bg-white/80 px-2.5 py-1 font-medium text-[#1D4ED8] hover:bg-blue-50"
                    >
                      Semua Tunggakan
                    </button>
                    {selectedMonths.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedMonths([])}
                        className="rounded-lg px-2 py-1 text-[#64748B] hover:text-red-700"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {ACADEMIC_MONTHS.map((m) => {
                    const alreadyPaid = activeStudent
                      ? sppPaymentMap.has(`${activeStudent.nis}__${m}`)
                      : false;
                    const checked = selectedMonths.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={alreadyPaid}
                        onClick={() => toggleMonth(m)}
                        className={`flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-all ${
                          alreadyPaid
                            ? 'cursor-not-allowed border-emerald-200/70 bg-emerald-50/70 text-emerald-700'
                            : checked
                              ? 'border-[#1D4ED8] bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] text-white shadow-sm scale-[1.01]'
                              : 'border-blue-200/70 bg-white/80 text-[#1E293B] hover:border-[#1D4ED8] hover:bg-blue-50'
                        }`}
                      >
                        {alreadyPaid && <Check className="h-3.5 w-3.5" />}
                        <span>{m}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedMonths.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 pt-3.5">
                    <label className="text-xs font-medium text-[#334155]">
                      Nominal SPP per bulan (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={sppNominalInput}
                      onChange={(e) => setSppNominalInput(e.target.value)}
                      className="h-9 w-40 rounded-lg border border-blue-200 bg-white/90 px-3 text-right font-mono text-sm font-semibold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                )}
              </section>

              {/* Step 3: Pilih Uang Kegiatan */}
              <section className="glass-panel rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#0F2952]">
                      3. Uang Kegiatan / Iuran Tambahan
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Centang kegiatan untuk dibayar bersama SPP dalam satu kuitansi
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openActModal()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Jenis baru</span>
                  </button>
                </div>

                {eligibleActivitiesForStudent.length === 0 ? (
                  <div className="glass-subtle mt-4 rounded-xl px-4 py-6 text-center text-xs text-[#475569]">
                    Belum ada jenis uang kegiatan untuk kelas{' '}
                    <strong>{activeStudent?.kelas || '-'}</strong>.
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {eligibleActivitiesForStudent.map(({ activity, paid, remaining }) => {
                      const isLunas = remaining === 0;
                      const state = selectedActivities[activity.idKegiatan];
                      const checked = Boolean(state?.checked);
                      return (
                        <div
                          key={activity.idKegiatan}
                          className={`rounded-xl border p-3.5 transition-all ${
                            isLunas
                              ? 'border-emerald-200/70 bg-emerald-50/40'
                              : checked
                                ? 'border-[#1D4ED8] bg-blue-50/75 shadow-sm'
                                : 'border-blue-100 bg-white/75 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <label className="flex flex-1 cursor-pointer items-start gap-3">
                              <input
                                type="checkbox"
                                disabled={isLunas}
                                checked={checked}
                                onChange={() =>
                                  toggleActivityItem(activity.idKegiatan, remaining)
                                }
                                className="mt-0.5 h-4 w-4 rounded border-blue-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-[#0F172A]">
                                  {activity.namaKegiatan}
                                </div>
                                <div className="mt-0.5 text-xs text-[#475569] tabular-nums">
                                  {activity.kategori} · Tarif {formatRupiah(activity.nominal)}
                                  {paid > 0 && !isLunas && (
                                    <span> · Terbayar {formatRupiah(paid)}</span>
                                  )}
                                </div>
                              </div>
                            </label>

                            <div className="shrink-0 text-right">
                              {isLunas ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <Check className="h-3.5 w-3.5" />
                                  Lunas
                                </span>
                              ) : checked ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs text-[#64748B]">Rp</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={state?.amount ?? ''}
                                    onChange={(e) =>
                                      updateActivityAmount(
                                        activity.idKegiatan,
                                        e.target.value
                                      )
                                    }
                                    className="h-8 w-32 rounded-lg border border-blue-300 bg-white px-2.5 text-right font-mono text-xs font-semibold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                                  />
                                </div>
                              ) : (
                                <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                                  Sisa {formatRupiah(remaining)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right Sticky Checkout Glass Card */}
            <div className="lg:col-span-5">
              <div className="glass-panel-strong sticky top-20 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-blue-100 pb-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#0F2952]">
                      Ringkasan Kuitansi
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {sortedSelectedMonths.length > 0 && chosenActivityEntries.length > 0
                        ? 'SPP & Kegiatan digabung dalam 1 kuitansi'
                        : 'Item terpilih akan dicetak jadi 1 kuitansi'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                    {totalSelectedCount} item
                  </span>
                </div>

                {/* Selected Items List */}
                <div className="mt-4 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {totalSelectedCount === 0 ? (
                    <div className="glass-subtle rounded-xl px-4 py-8 text-center text-xs text-[#64748B]">
                      Pilih bulan SPP atau centang uang kegiatan di sebelah kiri untuk mulai menyusun kuitansi.
                    </div>
                  ) : (
                    <>
                      {sortedSelectedMonths.map((bulan) => (
                        <div
                          key={`cart-spp-${bulan}`}
                          className="flex items-center justify-between gap-3 rounded-lg bg-white/75 px-3 py-2 text-xs ring-1 ring-blue-100"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#0F172A]">
                              SPP {bulan}
                            </span>
                            <span className="ml-1.5 text-[#64748B]">
                              · {tahunAjaran}
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                            {formatRupiah(sppPerMonth)}
                          </span>
                        </div>
                      ))}

                      {chosenActivityEntries.map((entry) => (
                        <div
                          key={`cart-act-${entry.activity.idKegiatan}`}
                          className="flex items-center justify-between gap-3 rounded-lg bg-white/75 px-3 py-2 text-xs ring-1 ring-sky-200/80"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[#0F172A]">
                              {entry.activity.namaKegiatan}
                            </span>
                            <span className="ml-1.5 text-[#64748B]">
                              · Kegiatan
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-[#0284C7] tabular-nums">
                            {formatRupiah(entry.payAmount)}
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>

                {/* Subtotals & Grand Total */}
                <div className="mt-4 space-y-1.5 border-t border-blue-100 pt-3.5 text-xs text-[#475569]">
                  {sppSubtotal > 0 && (
                    <div className="flex justify-between tabular-nums">
                      <span>Subtotal SPP ({sortedSelectedMonths.length} bulan)</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatRupiah(sppSubtotal)}
                      </span>
                    </div>
                  )}
                  {activitySubtotal > 0 && (
                    <div className="flex justify-between tabular-nums">
                      <span>
                        Subtotal Uang Kegiatan ({chosenActivityEntries.length} item)
                      </span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatRupiah(activitySubtotal)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between pt-2">
                    <span className="text-sm font-semibold text-[#0F2952]">
                      Total Bayar
                    </span>
                    <span className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
                      {formatRupiah(grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Payment Metadata */}
                <div className="mt-4 space-y-3 border-t border-blue-100 pt-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      Metode Pembayaran
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-blue-50/70 p-1">
                      {PAYMENT_METHODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMetode(m)}
                          className={`h-8 rounded-lg text-xs font-semibold transition-all ${
                            metode === m
                              ? 'bg-white text-[#1D4ED8] shadow-sm'
                              : 'text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {m === 'Transfer Bank' ? 'Transfer' : m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        Tanggal
                      </label>
                      <input
                        type="date"
                        required
                        value={tanggalBayar}
                        onChange={(e) => setTanggalBayar(e.target.value)}
                        className="h-9 w-full rounded-lg border border-blue-200 bg-white/90 px-2.5 font-mono text-xs outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        Petugas
                      </label>
                      <input
                        type="text"
                        value={petugas}
                        onChange={(e) => setPetugas(e.target.value)}
                        className="h-9 w-full rounded-lg border border-blue-200 bg-white/90 px-2.5 text-xs outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Misal: titip lewat wali kelas"
                      className="h-9 w-full rounded-lg border border-blue-200 bg-white/90 px-3 text-xs outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={totalSelectedCount === 0 || grandTotal <= 0}
                  className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-md shadow-blue-900/20 transition-all hover:-translate-y-0.5 hover:from-[#1E40AF] hover:to-[#0F2952] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                >
                  <Printer className="h-4 w-4" />
                  <span>
                    {sortedSelectedMonths.length > 0 && chosenActivityEntries.length > 0
                      ? 'Simpan & Cetak Kuitansi Gabungan'
                      : 'Simpan & Cetak Kuitansi'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )
      )}

      {/* ================= TAB 2: MATRIKS SPP ================= */}
      {subTab === 'matriks' && (
        <div className="space-y-4">
          <div className="glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama siswa, NIS, atau kelas..."
                className="h-9 w-full rounded-xl border border-blue-200/80 bg-white/85 pl-9 pr-3 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            >
              {kelasOptions.map((k) => (
                <option key={k} value={k}>
                  {k === 'Semua' ? 'Semua Kelas' : `Kelas ${k}`}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              aria-label="Tahun Ajaran"
              className="h-9 w-28 rounded-xl border border-blue-200/80 bg-white/85 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="glass-panel overflow-hidden rounded-2xl">
            {filteredMatrixStudents.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-[#475569]">
                Tidak ada data siswa yang sesuai filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-blue-100 bg-blue-50/50 text-xs font-semibold text-[#1E3A8A]">
                      <th className="sticky left-0 z-10 min-w-[210px] bg-blue-50/90 px-5 py-3 backdrop-blur-sm">
                        Siswa
                      </th>
                      {ACADEMIC_MONTHS.map((month) => (
                        <th
                          key={month}
                          className="min-w-[54px] whitespace-nowrap px-1.5 py-3 text-center"
                        >
                          {SHORT_MONTHS[month]}
                        </th>
                      ))}
                      <th className="whitespace-nowrap px-4 py-3 text-right">
                        Lunas
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100/60">
                    {filteredMatrixStudents.map((student) => {
                      let paidCount = 0;
                      return (
                        <tr
                          key={`${student.nis}-${student.rowIndex}`}
                          className="transition-colors hover:bg-blue-50/40"
                        >
                          <td className="sticky left-0 z-10 bg-white/85 px-5 py-2.5 backdrop-blur-sm">
                            <div className="font-semibold text-[#0F172A]">
                              {student.namaLengkap}
                            </div>
                            <div className="text-xs text-[#64748B] tabular-nums">
                              {student.nis} · {student.kelas}
                            </div>
                          </td>
                          {ACADEMIC_MONTHS.map((month) => {
                            const paid = sppPaymentMap.get(
                              `${student.nis}__${month}`
                            );
                            if (paid) paidCount += 1;
                            return (
                              <td key={month} className="px-1 py-2 text-center">
                                {paid ? (
                                  <button
                                    type="button"
                                    title={`Lunas · ${formatDateIndo(paid.tanggalBayar)} · Klik untuk cetak kuitansi`}
                                    onClick={() => {
                                      const groupedReceipt = receiptBySppRow.get(
                                        paid.rowIndex
                                      );
                                      if (groupedReceipt) {
                                        onViewReceipt(groupedReceipt);
                                      }
                                    }}
                                    className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-[#1D4ED8] transition-all hover:scale-105 hover:bg-blue-200"
                                  >
                                    <Check className="h-4 w-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    title={`Bayar SPP ${month} untuk ${student.namaLengkap}`}
                                    onClick={() => {
                                      handleSelectStudent(student);
                                      setSelectedMonths([month]);
                                      setSubTab('kasir');
                                    }}
                                    className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg border border-dashed border-blue-200 bg-white/50 text-xs text-[#94A3B8] transition-all hover:border-[#1D4ED8] hover:bg-blue-50 hover:text-[#1D4ED8]"
                                  >
                                    –
                                  </button>
                                )}
                              </td>
                            );
                          })}
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-semibold text-[#0F2952] tabular-nums">
                            {paidCount}/12
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-100 bg-blue-50/40 px-5 py-3 text-xs text-[#475569]">
              <span>
                Klik kotak kosong (–) untuk membuka Kasir Pembayaran, atau centang biru untuk cetak kuitansi.
              </span>
              <span className="tabular-nums">
                {filteredMatrixStudents.length} siswa · TA {tahunAjaran}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: JENIS KEGIATAN ================= */}
      {subTab === 'kegiatan' && (
        activitySummaries.length === 0 ? (
          <div className="glass-panel rounded-2xl px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[#0F172A]">
              Belum ada jenis uang kegiatan
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Buat jenis kegiatan seperti Study Tour, Seragam, LDKS, atau Ujian Semester agar bisa dibayarkan bersama SPP.
            </p>
            <button
              type="button"
              onClick={() => openActModal()}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Kegiatan Pertama</span>
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activitySummaries.map(
              ({
                activity,
                eligibleStudents,
                totalCollected,
                totalTarget,
                lunasCount,
                sebagianCount,
                pct,
              }) => (
                <div
                  key={activity.idKegiatan}
                  className="glass-panel glass-interactive flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#475569]">
                          {activity.kategori} · {activity.targetKelas}
                        </p>
                        <h3 className="mt-1 text-base font-semibold text-[#0F172A]">
                          {activity.namaKegiatan}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openActModal(activity)}
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-blue-50 hover:text-[#1D4ED8]"
                          aria-label="Edit kegiatan"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteActivity(activity)}
                          className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                          aria-label="Hapus kegiatan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-4">
                      <div>
                        <span className="text-xs text-[#64748B]">Tarif per siswa</span>
                        <div className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                          {formatRupiah(activity.nominal)}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-[#64748B]">Terkumpul</span>
                        <div className="font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                          {formatRupiah(totalCollected)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#1D4ED8] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-[#475569] tabular-nums">
                        <span>
                          {lunasCount} lunas
                          {sebagianCount > 0 ? ` · ${sebagianCount} cicilan` : ''} ·{' '}
                          {eligibleStudents.length} siswa target
                        </span>
                        <span className="font-mono font-semibold text-[#1D4ED8]">
                          {pct}%
                        </span>
                      </div>
                    </div>

                    {(activity.batasBayar || activity.keterangan) && (
                      <p className="mt-3 text-xs text-[#64748B]">
                        {activity.batasBayar && (
                          <span>Batas bayar: {formatDateIndo(activity.batasBayar)}</span>
                        )}
                        {activity.batasBayar && activity.keterangan && <span> · </span>}
                        {activity.keterangan}
                      </p>
                    )}
                    {totalTarget > 0 && (
                      <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                        Target keseluruhan: {formatRupiah(totalTarget)}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-end gap-2 border-t border-blue-100 pt-3.5">
                    <button
                      type="button"
                      onClick={() => setTrackActivityId(activity.idKegiatan)}
                      className="h-8 whitespace-nowrap rounded-lg border border-blue-200 bg-white/80 px-3 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50"
                    >
                      Cek Status Siswa
                    </button>
                    <button
                      type="button"
                      disabled={data.students.length === 0}
                      onClick={() => {
                        if (activeStudent) {
                          const paid =
                            paidByActivityAndStudent.get(
                              `${activity.idKegiatan}__${activeStudent.nis}`
                            ) ?? 0;
                          const rem = Math.max(activity.nominal - paid, 0);
                          setSelectedActivities({
                            [activity.idKegiatan]: {
                              checked: true,
                              amount: String(rem > 0 ? rem : activity.nominal),
                            },
                          });
                        }
                        setSubTab('kasir');
                      }}
                      className="h-8 whitespace-nowrap rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                    >
                      Bayar di Kasir
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )
      )}

      {/* ================= TAB 4: RIWAYAT TRANSAKSI GABUNGAN ================= */}
      {subTab === 'riwayat' && (
        <div className="space-y-4">
          <div className="glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari siswa, no. kuitansi, SPP, atau kegiatan..."
                className="h-9 w-full rounded-xl border border-blue-200/80 bg-white/85 pl-9 pr-3 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <select
              value={riwayatFilter}
              onChange={(e) =>
                setRiwayatFilter(e.target.value as 'Semua' | 'Gabungan' | 'SPP' | 'Kegiatan')
              }
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            >
              <option value="Semua">Semua Jenis</option>
              <option value="Gabungan">Gabungan (SPP + Kegiatan)</option>
              <option value="SPP">SPP Saja</option>
              <option value="Kegiatan">Kegiatan Saja</option>
            </select>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
            >
              {kelasOptions.map((k) => (
                <option key={k} value={k}>
                  {k === 'Semua' ? 'Semua Kelas' : `Kelas ${k}`}
                </option>
              ))}
            </select>
          </div>

          <div className="glass-panel overflow-hidden rounded-2xl">
            {filteredHistory.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-[#475569]">
                Belum ada riwayat transaksi yang sesuai filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-blue-100 bg-blue-50/50 text-xs font-semibold text-[#1E3A8A]">
                      <th className="whitespace-nowrap px-5 py-3">Tanggal</th>
                      <th className="whitespace-nowrap px-4 py-3">No. Kuitansi</th>
                      <th className="whitespace-nowrap px-4 py-3">Siswa</th>
                      <th className="px-4 py-3">Rincian Item</th>
                      <th className="whitespace-nowrap px-4 py-3">Jenis</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
                      <th className="whitespace-nowrap px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100/60">
                    {filteredHistory.map((tx) => (
                      <tr
                        key={tx.groupId}
                        className="transition-colors hover:bg-blue-50/40"
                      >
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[#475569] tabular-nums">
                          {formatDateIndo(tx.tanggalBayar)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-[#0F2952] tabular-nums">
                          {tx.groupId}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="font-semibold text-[#0F172A]">
                            {tx.namaSiswa}
                          </div>
                          <div className="text-xs text-[#64748B]">
                            {tx.nis} · {tx.kelas}
                          </div>
                        </td>
                        <td className="max-w-xs px-4 py-3 text-xs text-[#334155]">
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
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewReceipt(groupedTxToReceipt(tx))}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-white/85 px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Kuitansi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteGroupedTx(tx)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/85 text-red-700 hover:bg-red-50"
                              aria-label="Hapus kuitansi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Jenis Kegiatan */}
      {actModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel-strong w-full max-w-lg rounded-2xl">
            <div className="flex items-center justify-between border-b border-blue-100 px-6 py-4">
              <h3 className="text-base font-semibold text-[#0F2952]">
                {editingAct ? 'Edit Jenis Kegiatan' : 'Tambah Jenis Kegiatan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setActModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAct} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Nama Kegiatan / Iuran
                </label>
                <input
                  type="text"
                  required
                  value={namaKegiatan}
                  onChange={(e) => setNamaKegiatan(e.target.value)}
                  placeholder="Contoh: Study Tour Kelas 8"
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Kategori
                  </label>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  >
                    {ACTIVITY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Nominal per Siswa (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={nominalAct}
                    onChange={(e) => setNominalAct(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Target Kelas
                  </label>
                  <input
                    type="text"
                    list="kelas-target-list"
                    value={targetKelas}
                    onChange={(e) => setTargetKelas(e.target.value)}
                    placeholder="Semua Kelas atau 8A, 8B"
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                  <datalist id="kelas-target-list">
                    {kelasActivityOptions.map((k) => (
                      <option key={k} value={k} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Batas Bayar (Opsional)
                  </label>
                  <input
                    type="date"
                    value={batasBayar}
                    onChange={(e) => setBatasBayar(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                  Keterangan (Opsional)
                </label>
                <input
                  type="text"
                  value={keteranganAct}
                  onChange={(e) => setKeteranganAct(e.target.value)}
                  placeholder="Misal: Bisa dicicil maksimal 3 kali"
                  className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActModalOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-[#1E293B] hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white hover:from-[#1E40AF] hover:to-[#0F2952]"
                >
                  Lanjut Konfirmasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Status Pelunasan Per Kegiatan */}
      {trackedSummary && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel-strong flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl">
            <div className="flex items-center justify-between border-b border-blue-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F2952]">
                  Status · {trackedSummary.activity.namaKegiatan}
                </h3>
                <p className="text-xs text-[#475569] tabular-nums">
                  Tarif {formatRupiah(trackedSummary.activity.nominal)} ·{' '}
                  {trackedSummary.lunasCount} dari{' '}
                  {trackedSummary.eligibleStudents.length} siswa lunas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackActivityId(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto">
              {trackedSummary.eligibleStudents.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#475569]">
                  Tidak ada siswa aktif yang masuk target kelas kegiatan ini.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-blue-100 bg-blue-50/50 text-xs font-semibold text-[#1E3A8A]">
                      <th className="px-5 py-3">Siswa</th>
                      <th className="px-4 py-3 text-right">Terbayar</th>
                      <th className="px-4 py-3 text-right">Sisa</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100/60">
                    {trackedSummary.eligibleStudents.map((s) => {
                      const paid =
                        paidByActivityAndStudent.get(
                          `${trackedSummary.activity.idKegiatan}__${s.nis}`
                        ) ?? 0;
                      const rem = Math.max(
                        trackedSummary.activity.nominal - paid,
                        0
                      );
                      const status =
                        rem === 0
                          ? 'Lunas'
                          : paid > 0
                            ? 'Sebagian'
                            : 'Belum Lunas';
                      return (
                        <tr key={s.nis} className="hover:bg-blue-50/40">
                          <td className="px-5 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {s.namaLengkap}
                            </div>
                            <div className="text-xs text-[#64748B]">
                              {s.nis} · {s.kelas}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs text-[#0F172A] tabular-nums">
                            {formatRupiah(paid)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs text-[#475569] tabular-nums">
                            {formatRupiah(rem)}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-semibold">
                            <span
                              className={
                                status === 'Lunas'
                                  ? 'text-emerald-700'
                                  : status === 'Sebagian'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }
                            >
                              {status}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 text-right">
                            {rem > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectStudent(s);
                                  setSelectedActivities({
                                    [trackedSummary.activity.idKegiatan]: {
                                      checked: true,
                                      amount: String(rem),
                                    },
                                  });
                                  setTrackActivityId(null);
                                  setSubTab('kasir');
                                }}
                                className="h-7 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                              >
                                Bayar
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
