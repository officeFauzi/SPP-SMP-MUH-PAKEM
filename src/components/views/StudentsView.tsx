import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Upload,
  X,
  Copy,
  Check,
  Eye,
  ShoppingBag,
} from 'lucide-react';
import { SchoolData, StudentRecord, StudentStatus } from '../../types';
import {
  ACADEMIC_MONTHS,
  formatDateIndo,
  formatRupiah,
  parseNumber,
} from '../../utils/format';

interface StudentsViewProps {
  data: SchoolData;
  onAddStudents: (students: Omit<StudentRecord, 'rowIndex'>[]) => void;
  onUpdateStudent: (student: StudentRecord) => void;
  onDeleteStudent: (student: StudentRecord) => void;
  onPayForStudent: (nis: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  data,
  onAddStudents,
  onUpdateStudent,
  onDeleteStudent,
  onPayForStudent,
}) => {
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [nis, setNis] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [kelas, setKelas] = useState('');
  const [namaWali, setNamaWali] = useState('');
  const [noHpWali, setNoHpWali] = useState('');
  const [nominalSpp, setNominalSpp] = useState('');
  const [status, setStatus] = useState<StudentStatus>('Aktif');

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const [detailStudent, setDetailStudent] = useState<StudentRecord | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const kelasOptions = useMemo(() => {
    const set = new Set<string>();
    data.students.forEach((s) => {
      if (s.kelas) set.add(s.kelas);
    });
    return ['Semua', ...Array.from(set).sort()];
  }, [data.students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.students.filter((s) => {
      if (filterKelas !== 'Semua' && s.kelas !== filterKelas) return false;
      if (filterStatus !== 'Semua' && s.status !== filterStatus) return false;
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        s.namaWali.toLowerCase().includes(q)
      );
    });
  }, [data.students, filterKelas, filterStatus, search]);

  const openModal = (student?: StudentRecord) => {
    if (student) {
      setEditing(student);
      setNis(student.nis);
      setNamaLengkap(student.namaLengkap);
      setKelas(student.kelas);
      setNamaWali(student.namaWali);
      setNoHpWali(student.noHpWali);
      setNominalSpp(String(student.nominalSpp));
      setStatus(student.status);
    } else {
      setEditing(null);
      setNis('');
      setNamaLengkap('');
      setKelas('');
      setNamaWali('');
      setNoHpWali('');
      setNominalSpp(String(data.settings.nominalSppDefault));
      setStatus('Aktif');
    }
    setModalOpen(true);
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const sppVal = parseNumber(nominalSpp) || data.settings.nominalSppDefault;
    if (editing) {
      onUpdateStudent({
        ...editing,
        nis: nis.trim(),
        namaLengkap: namaLengkap.trim(),
        kelas: kelas.trim(),
        namaWali: namaWali.trim(),
        noHpWali: noHpWali.trim(),
        nominalSpp: sppVal,
        status,
      });
    } else {
      onAddStudents([
        {
          nis: nis.trim(),
          namaLengkap: namaLengkap.trim(),
          kelas: kelas.trim(),
          namaWali: namaWali.trim(),
          noHpWali: noHpWali.trim(),
          nominalSpp: sppVal,
          status,
        },
      ]);
    }
    setModalOpen(false);
  };

  const parsedImportRows = useMemo<Omit<StudentRecord, 'rowIndex'>[]>(() => {
    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const out: Omit<StudentRecord, 'rowIndex'>[] = [];
    for (const line of lines) {
      const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 2) continue;
      if (cols[0].toLowerCase() === 'nis') continue;
      out.push({
        nis: cols[0] ?? '',
        namaLengkap: cols[1] ?? '',
        kelas: cols[2] ?? '',
        namaWali: cols[3] ?? '',
        noHpWali: cols[4] ?? '',
        nominalSpp: cols[5]
          ? parseNumber(cols[5]) || data.settings.nominalSppDefault
          : data.settings.nominalSppDefault,
        status: 'Aktif',
      });
    }
    return out;
  }, [importText, data.settings.nominalSppDefault]);

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedImportRows.length === 0) return;
    setImportOpen(false);
    setImportText('');
    onAddStudents(parsedImportRows);
  };

  const detailInfo = useMemo(() => {
    if (!detailStudent) return null;
    const sppPaid = data.sppPayments.filter(
      (p) =>
        p.nis === detailStudent.nis &&
        (!p.tahunAjaran || p.tahunAjaran === data.settings.tahunAjaran)
    );
    const paidMonthsSet = new Set(sppPaid.map((p) => p.bulan));
    const unpaidMonths = ACADEMIC_MONTHS.filter((m) => !paidMonthsSet.has(m));

    const actBalances = data.activities
      .filter(
        (act) =>
          act.targetKelas === 'Semua Kelas' ||
          act.targetKelas
            .split(',')
            .map((x) => x.trim().toLowerCase())
            .includes(detailStudent.kelas.toLowerCase())
      )
      .map((act) => {
        const paid = data.activityPayments
          .filter(
            (p) => p.idKegiatan === act.idKegiatan && p.nis === detailStudent.nis
          )
          .reduce((sum, p) => sum + p.nominal, 0);
        return {
          activity: act,
          paid,
          remaining: Math.max(act.nominal - paid, 0),
        };
      });

    const actHistory = data.activityPayments.filter(
      (p) => p.nis === detailStudent.nis
    );

    const unpaidActLines = actBalances
      .filter((a) => a.remaining > 0)
      .map((a) => `- ${a.activity.namaKegiatan}: ${formatRupiah(a.remaining)}`);

    const waLines = [
      `Assalamu'alaikum / Selamat pagi Bapak/Ibu ${detailStudent.namaWali || 'Wali Murid'},`,
      '',
      `Berikut ringkasan administrasi sekolah (${data.settings.namaSekolah}) untuk siswa:`,
      `Nama: ${detailStudent.namaLengkap}`,
      `NIS / Kelas: ${detailStudent.nis} / ${detailStudent.kelas}`,
      `Tahun Ajaran: ${data.settings.tahunAjaran}`,
      '',
    ];
    if (unpaidMonths.length > 0) {
      waLines.push(
        `SPP belum lunas (${unpaidMonths.length} bulan): ${unpaidMonths.join(', ')}`
      );
      waLines.push(
        `Estimasi SPP: ${formatRupiah(unpaidMonths.length * detailStudent.nominalSpp)}`
      );
    } else {
      waLines.push('SPP tahun ajaran ini: Sudah lunas seluruhnya.');
    }
    if (unpaidActLines.length > 0) {
      waLines.push('');
      waLines.push('Sisa uang kegiatan:');
      waLines.push(...unpaidActLines);
    }
    waLines.push('', 'Terima kasih atas kerja samanya.');

    return {
      sppPaid,
      unpaidMonths,
      actBalances,
      actHistory,
      waMessage: waLines.join('\n'),
    };
  }, [detailStudent, data]);

  const handleCopyWa = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#475569] tabular-nums">
          Total <strong className="text-[#0F2952]">{data.students.length}</strong> siswa
          terdaftar di spreadsheet
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-blue-200 bg-white/80 px-4 text-sm font-medium text-[#1E3A8A] transition-colors hover:bg-white"
          >
            <Upload className="h-4 w-4 text-[#1D4ED8]" />
            <span>Impor Banyak Siswa</span>
          </button>
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#1E40AF] hover:to-[#0F2952]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Siswa</span>
          </button>
        </div>
      </div>

      <div className="glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, NIS, kelas, atau wali..."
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
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="h-9 rounded-xl border border-blue-200/80 bg-white/85 px-3 text-sm outline-none focus:border-[#1D4ED8]"
        >
          <option value="Semua">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Lulus">Lulus</option>
          <option value="Pindah">Pindah</option>
        </select>
      </div>

      <div className="glass-panel overflow-hidden rounded-2xl">
        {filteredStudents.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[#1E293B]">
              {data.students.length === 0
                ? 'Belum ada data siswa'
                : 'Tidak ada siswa sesuai pencarian'}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {data.students.length === 0
                ? 'Tambahkan siswa satu per satu atau tempel daftar dari Excel / Google Sheets.'
                : 'Ubah kata kunci pencarian atau filter kelas Anda.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-blue-100 bg-blue-50/50 text-xs font-semibold text-[#1E3A8A]">
                  <th className="whitespace-nowrap px-5 py-3">NIS</th>
                  <th className="whitespace-nowrap px-4 py-3">Nama Lengkap</th>
                  <th className="whitespace-nowrap px-4 py-3">Kelas</th>
                  <th className="whitespace-nowrap px-4 py-3">Wali / No. HP</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Tarif SPP</th>
                  <th className="whitespace-nowrap px-4 py-3">Status</th>
                  <th className="whitespace-nowrap px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100/60">
                {filteredStudents.map((s) => (
                  <tr
                    key={`${s.nis}-${s.rowIndex}`}
                    className="transition-colors hover:bg-blue-50/40"
                  >
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[#475569] tabular-nums">
                      {s.nis}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#0F172A]">
                      {s.namaLengkap}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#1E293B]">
                      {s.kelas || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="text-[#1E293B]">{s.namaWali || '-'}</div>
                      {s.noHpWali && (
                        <div className="font-mono text-xs text-[#64748B] tabular-nums">
                          {s.noHpWali}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-medium text-[#0F172A] tabular-nums">
                      {formatRupiah(s.nominalSpp)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          s.status === 'Aktif' ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                        }
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPayForStudent(s.nis)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Bayar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailStudent(s)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-white/85 px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Rincian</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal(s)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/85 text-[#475569] hover:bg-blue-50"
                          aria-label="Edit siswa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(s)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/85 text-red-700 hover:bg-red-50"
                          aria-label="Hapus siswa"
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

      {/* Modal Tambah / Edit Siswa */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel-strong w-full max-w-lg rounded-2xl">
            <div className="flex items-center justify-between border-b border-blue-100 px-6 py-4">
              <h3 className="text-base font-semibold text-[#0F2952]">
                {editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    NIS / NISN
                  </label>
                  <input
                    type="text"
                    required
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    placeholder="Contoh: 2026001"
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Kelas
                  </label>
                  <input
                    type="text"
                    required
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="Contoh: 7A"
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Nama Lengkap Siswa
                  </label>
                  <input
                    type="text"
                    required
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Nama Wali / Orang Tua
                  </label>
                  <input
                    type="text"
                    value={namaWali}
                    onChange={(e) => setNamaWali(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    No. HP / WhatsApp Wali
                  </label>
                  <input
                    type="text"
                    value={noHpWali}
                    onChange={(e) => setNoHpWali(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Tarif SPP / Bulan (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={nominalSpp}
                    onChange={(e) => setNominalSpp(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 font-mono text-sm outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StudentStatus)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white/90 px-3 text-sm outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Lulus">Lulus</option>
                    <option value="Pindah">Pindah</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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

      {/* Modal Impor Banyak Siswa */}
      {importOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel-strong max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl">
            <div className="flex items-center justify-between border-b border-blue-100 px-6 py-4">
              <h3 className="text-base font-semibold text-[#0F2952]">
                Impor Banyak Siswa (Excel / CSV)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleImportSubmit} className="space-y-4 p-6">
              <p className="text-xs leading-relaxed text-[#475569]">
                Salin baris dari Excel / Google Sheets atau ketik satu siswa per baris:{' '}
                <code className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[#0F2952]">
                  NIS, Nama Lengkap, Kelas, Nama Wali, No HP, Tarif SPP
                </code>
                . Tarif SPP boleh kosong untuk memakai default (
                {formatRupiah(data.settings.nominalSppDefault)}).
              </p>

              <textarea
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'2026001, Budi Santoso, 7A, Hendra, 081234567890, 250000\n2026002, Siti Aminah, 7A, Rahma, 081398765432, 250000'}
                className="w-full rounded-xl border border-blue-200 bg-white/90 p-3 font-mono text-xs outline-none focus:border-[#1D4ED8]"
              />

              {parsedImportRows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-blue-100 bg-white/80">
                  <div className="bg-blue-50/60 px-4 py-2 text-xs font-semibold text-[#0F2952]">
                    Pratinjau: {parsedImportRows.length} siswa siap ditambahkan
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <tbody className="divide-y divide-blue-100/50">
                        {parsedImportRows.slice(0, 10).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-1.5 font-mono">{row.nis}</td>
                            <td className="px-3 py-1.5 font-medium">{row.namaLengkap}</td>
                            <td className="px-3 py-1.5">{row.kelas}</td>
                            <td className="px-4 py-1.5 text-right font-mono tabular-nums">
                              {formatRupiah(row.nominalSpp)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-[#1E293B] hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={parsedImportRows.length === 0}
                  className="h-10 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white hover:from-[#1E40AF] hover:to-[#0F2952] disabled:opacity-50"
                >
                  Impor {parsedImportRows.length} Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Rincian Siswa */}
      {detailStudent && detailInfo && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-panel-strong flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl">
            <div className="flex items-start justify-between border-b border-blue-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F2952]">
                  {detailStudent.namaLengkap}
                </h3>
                <p className="text-xs text-[#475569] tabular-nums">
                  NIS {detailStudent.nis} · Kelas {detailStudent.kelas} · Wali:{' '}
                  {detailStudent.namaWali || '-'}{' '}
                  {detailStudent.noHpWali ? `(${detailStudent.noHpWali})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-blue-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1E3A8A]">
                  Ringkasan SPP TA {data.settings.tahunAjaran}
                </h4>
                <p className="mt-1.5 text-sm text-[#0F172A] tabular-nums">
                  {12 - detailInfo.unpaidMonths.length} dari 12 bulan lunas · Tarif{' '}
                  {formatRupiah(detailStudent.nominalSpp)}/bulan
                </p>
                {detailInfo.unpaidMonths.length > 0 && (
                  <p className="mt-1 text-xs text-red-700">
                    Belum lunas: {detailInfo.unpaidMonths.join(', ')}
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1E3A8A]">
                  Tagihan Uang Kegiatan
                </h4>
                {detailInfo.actBalances.length === 0 ? (
                  <p className="mt-1 text-xs text-[#64748B]">
                    Tidak ada tagihan kegiatan untuk kelas ini.
                  </p>
                ) : (
                  <div className="glass-subtle mt-2 divide-y divide-blue-100/70 rounded-xl">
                    {detailInfo.actBalances.map((ab) => (
                      <div
                        key={ab.activity.idKegiatan}
                        className="flex items-center justify-between px-4 py-2.5 text-sm"
                      >
                        <div>
                          <div className="font-medium text-[#0F172A]">
                            {ab.activity.namaKegiatan}
                          </div>
                          <div className="text-xs text-[#64748B] tabular-nums">
                            Terbayar {formatRupiah(ab.paid)} /{' '}
                            {formatRupiah(ab.activity.nominal)}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            ab.remaining === 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {ab.remaining === 0
                            ? 'Lunas'
                            : `Sisa ${formatRupiah(ab.remaining)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-subtle rounded-xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#0F2952]">
                    Teks Pengingat untuk Wali Murid (WhatsApp)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyWa(detailInfo.waMessage)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 text-xs font-medium text-[#1E3A8A] hover:bg-blue-50"
                  >
                    {copiedWa ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Pesan</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#334155]">
                  {detailInfo.waMessage}
                </pre>
              </div>

              {(detailInfo.sppPaid.length > 0 || detailInfo.actHistory.length > 0) && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#1E3A8A]">
                    Riwayat Pembayaran Terakhir
                  </h4>
                  <div className="mt-2 divide-y divide-blue-100/70 rounded-xl border border-blue-100 bg-white/80">
                    {detailInfo.sppPaid.map((p) => (
                      <div
                        key={`s-${p.rowIndex}`}
                        className="flex items-center justify-between px-4 py-2 text-xs"
                      >
                        <span>
                          SPP {p.bulan} · {formatDateIndo(p.tanggalBayar)}
                        </span>
                        <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                          {formatRupiah(p.nominal)}
                        </span>
                      </div>
                    ))}
                    {detailInfo.actHistory.map((p) => (
                      <div
                        key={`a-${p.rowIndex}`}
                        className="flex items-center justify-between px-4 py-2 text-xs"
                      >
                        <span>
                          {p.namaKegiatan} · {formatDateIndo(p.tanggalBayar)}
                        </span>
                        <span className="font-mono font-semibold text-[#0284C7] tabular-nums">
                          {formatRupiah(p.nominal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end border-t border-blue-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const targetNis = detailStudent.nis;
                    setDetailStudent(null);
                    onPayForStudent(targetNis);
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] px-5 text-sm font-semibold text-white hover:from-[#1E40AF] hover:to-[#0F2952]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>Bayar di Kasir Pembayaran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
