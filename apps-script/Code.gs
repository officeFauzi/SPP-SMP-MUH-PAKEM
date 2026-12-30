/**
 * KasSekolah — Google Apps Script Server (Code.gs)
 *
 * Cara Pasang (Tanpa Vercel, Tanpa GitHub, Tanpa Pop-up Login):
 * 1. Buka file Google Sheets sekolah Anda.
 * 2. Klik menu Ekstensi -> Apps Script.
 * 3. Hapus semua isi Code.gs lama, lalu tempel seluruh isi file ini -> Simpan (Ctrl+S).
 * 4. Klik tombol (+) di samping "File" -> pilih "HTML" -> beri nama persis: Index
 * 5. Hapus semua isi Index.html baru, lalu tempel seluruh isi file apps-script/Index.html -> Simpan.
 * 6. Klik "Terapkan" -> "Deployment baru" -> pilih jenis "Aplikasi web".
 * 7. Jalankan sebagai: "Saya" | Yang memiliki akses: "Siapa saja" (atau sesuai kebutuhan).
 * 8. Klik "Terapkan" -> izinkan akses Sheets sekali -> buka URL Web App yang muncul!
 */

const TABS = {
  Pengaturan: ['Kunci', 'Nilai'],
  Data_Siswa: [
    'NIS',
    'Nama Lengkap',
    'Kelas',
    'Nama Wali',
    'No HP Wali',
    'Nominal SPP',
    'Status',
  ],
  Pembayaran_SPP: [
    'ID Transaksi',
    'Tanggal Bayar',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'Bulan',
    'Tahun Ajaran',
    'Nominal',
    'Metode',
    'Petugas',
    'Catatan',
  ],
  Jenis_Kegiatan: [
    'ID Kegiatan',
    'Nama Kegiatan',
    'Kategori',
    'Nominal',
    'Batas Bayar',
    'Target Kelas',
    'Keterangan',
  ],
  Pembayaran_Kegiatan: [
    'ID Transaksi',
    'Tanggal Bayar',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'ID Kegiatan',
    'Nama Kegiatan',
    'Nominal',
    'Metode',
    'Petugas',
    'Catatan',
  ],
};

function ensureTabs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, TABS[name].length)
        .setBackground('#1D4ED8')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    } else if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, TABS[name].length)
        .setBackground('#1D4ED8')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    }
  });
  return ss;
}

function readAll_() {
  const ss = ensureTabs_();
  const data = {};
  Object.keys(TABS).forEach(function (name) {
    const sh = ss.getSheetByName(name);
    data[name] = sh.getDataRange().getDisplayValues();
  });
  return {
    ok: true,
    info: {
      spreadsheetId: ss.getId(),
      title: ss.getName(),
      url: ss.getUrl(),
      sheetNames: ss.getSheets().map(function (s) {
        return s.getName();
      }),
    },
    tabs: data,
  };
}

/**
 * Menampilkan aplikasi web KasSekolah langsung dari Index.html
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.mode === 'json') {
    try {
      return ContentService.createTextOutput(JSON.stringify(readAll_())).setMimeType(
        ContentService.MimeType.JSON
      );
    } catch (err) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: String(err) })
      ).setMimeType(ContentService.MimeType.JSON);
    }
  }

  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('KasSekolah — Pembayaran SPP & Uang Kegiatan')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* =========================================================
 * Fungsi Server untuk google.script.run (dari Index.html)
 * ========================================================= */

function gasReadAll() {
  try {
    return readAll_();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function gasSaveSettings(rows) {
  try {
    const ss = ensureTabs_();
    const sh = ss.getSheetByName('Pengaturan');
    sh.clearContents();
    if (rows && rows.length > 0) {
      sh.getRange(1, 1, rows.length, rows[0].length)
        .setNumberFormat('@')
        .setValues(
          rows.map(function (r) {
            return r.map(function (v) {
              return String(v == null ? '' : v);
            });
          })
        );
      sh.getRange(1, 1, 1, rows[0].length)
        .setBackground('#1D4ED8')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
    }
    return readAll_();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function gasAppendRows(tab, rows) {
  try {
    const ss = ensureTabs_();
    const sh = ss.getSheetByName(tab);
    if (!sh) throw new Error('Sheet tidak ditemukan: ' + tab);
    if (rows && rows.length > 0) {
      const startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, rows.length, rows[0].length)
        .setNumberFormat('@')
        .setValues(
          rows.map(function (r) {
            return r.map(function (v) {
              return String(v == null ? '' : v);
            });
          })
        );
    }
    return readAll_();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function gasUpdateRow(tab, rowIndex, row) {
  try {
    const ss = ensureTabs_();
    const sh = ss.getSheetByName(tab);
    if (!sh) throw new Error('Sheet tidak ditemukan: ' + tab);
    sh.getRange(Number(rowIndex), 1, 1, row.length)
      .setNumberFormat('@')
      .setValues([
        row.map(function (v) {
          return String(v == null ? '' : v);
        }),
      ]);
    return readAll_();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function gasDeleteRows(deletions) {
  try {
    const ss = ensureTabs_();
    const sorted = (deletions || []).slice().sort(function (a, b) {
      return Number(b.rowIndex) - Number(a.rowIndex);
    });
    sorted.forEach(function (d) {
      const sh = ss.getSheetByName(d.tab);
      const idx = Number(d.rowIndex);
      if (sh && idx > 1 && idx <= sh.getLastRow()) {
        sh.deleteRow(idx);
      }
    });
    return readAll_();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/* =========================================================
 * Endpoint POST Opsional (bila dipanggil dari Vercel/eksternal)
 * ========================================================= */

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action;
    let result;
    if (action === 'read') result = gasReadAll();
    else if (action === 'saveSettings') result = gasSaveSettings(body.rows);
    else if (action === 'appendRows') result = gasAppendRows(body.tab, body.rows);
    else if (action === 'updateRow')
      result = gasUpdateRow(body.tab, body.rowIndex, body.row);
    else if (action === 'deleteRows') result = gasDeleteRows(body.deletions);
    else result = { ok: false, error: 'Aksi tidak dikenal: ' + action };

    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
