import { SchoolData, SchoolSettings, SpreadsheetInfo } from '../types';
import {
  RawAppsScriptResponse,
  parseAppsScriptTabs,
} from './appsScriptService';

interface GasRunChain {
  withSuccessHandler: (cb: (res: RawAppsScriptResponse) => void) => GasRunChain;
  withFailureHandler: (cb: (err: unknown) => void) => GasRunChain;
}

interface GoogleWindow extends Window {
  google?: {
    script?: {
      run?: GasRunChain;
    };
  };
}

export function isGasEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as GoogleWindow).google?.script?.run);
}

function callGas(
  method: string,
  args: unknown[] = []
): Promise<{ data: SchoolData; info: SpreadsheetInfo }> {
  return new Promise((resolve, reject) => {
    const run = (window as GoogleWindow).google?.script?.run;
    if (!run) {
      reject(new Error('Lingkungan Google Apps Script tidak tersedia.'));
      return;
    }

    const runner = run
      .withSuccessHandler((json: RawAppsScriptResponse) => {
        if (!json || !json.ok || !json.info || !json.tabs) {
          reject(
            new Error(
              json?.error || 'Respon server Google Apps Script tidak lengkap.'
            )
          );
          return;
        }
        resolve({
          info: json.info,
          data: parseAppsScriptTabs(json.tabs, json.info.title || 'SMP Anda'),
        });
      })
      .withFailureHandler((err: unknown) => {
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : 'Terjadi kesalahan pada Google Apps Script.';
        reject(new Error(msg));
      }) as unknown as Record<string, (...fnArgs: unknown[]) => void>;

    const fn = runner[method];
    if (typeof fn !== 'function') {
      reject(new Error(`Fungsi Apps Script "${method}" tidak ditemukan di Code.gs.`));
      return;
    }
    fn(...args);
  });
}

export function gasReadAll() {
  return callGas('gasReadAll');
}

export function gasSaveSettings(settings: SchoolSettings) {
  const safeLogoUrl =
    settings.logoUrl && /^https?:\/\//i.test(settings.logoUrl.trim())
      ? settings.logoUrl.trim()
      : '';
  const rows = [
    ['Kunci', 'Nilai'],
    ['namaSekolah', settings.namaSekolah],
    ['alamatSekolah', settings.alamatSekolah],
    ['teleponSekolah', settings.teleponSekolah],
    ['tahunAjaran', settings.tahunAjaran],
    ['nominalSppDefault', String(settings.nominalSppDefault)],
    ['namaBendahara', settings.namaBendahara],
    ['logoUrl', safeLogoUrl],
  ];
  return callGas('gasSaveSettings', [rows]);
}

export function gasAppendRows(tab: string, rows: (string | number)[][]) {
  return callGas('gasAppendRows', [tab, rows]);
}

export function gasUpdateRow(
  tab: string,
  rowIndex: number,
  row: (string | number)[]
) {
  return callGas('gasUpdateRow', [tab, rowIndex, row]);
}

export function gasDeleteRows(deletions: { tab: string; rowIndex: number }[]) {
  return callGas('gasDeleteRows', [deletions]);
}
