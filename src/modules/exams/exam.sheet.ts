import * as XLSX from 'xlsx';
import { AppError } from '../../utils/app-error.js';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

export function normalizeDigitsToEnglish(input: string): string {
  return input
    .trim()
    .replace(/[০-৯]/g, (ch) => String(BANGLA_DIGITS.indexOf(ch)));
}

/**
 * আপনার নির্ধারিত নিয়ম: ফাঁকা বা অবৈধ নম্বরকে 0 হিসেবে গণ্য করবে।
 */
export function parseMarkOrZero(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  const str = normalizeDigitsToEnglish(String(raw)).replace(/,/g, '').trim();
  if (!str) return 0;
  const num = Number(str);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function extractGoogleSheetId(sheetUrl: string): string | null {
  const match = sheetUrl.trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : null;
}

export function buildGoogleSheetCsvExportUrl(
  sheetUrl: string,
  sheetName?: string,
): string {
  const sheetId = extractGoogleSheetId(sheetUrl);
  if (!sheetId) {
    throw new AppError(400, 'Invalid Google Sheet URL.');
  }
  const base = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  if (sheetName && sheetName.trim()) {
    return `${base}&sheet=${encodeURIComponent(sheetName.trim())}`;
  }
  return base;
}

export async function fetchPublicGoogleSheetBuffer(
  sheetUrl: string,
  sheetName?: string,
): Promise<Buffer> {
  const exportUrl = buildGoogleSheetCsvExportUrl(sheetUrl, sheetName);
  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new AppError(
      400,
      `Failed to fetch Google Sheet (HTTP ${response.status}). Ensure the sheet is publicly viewable or shared by link.`,
    );
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export function readMatrixFromWorkbookBuffer(
  buffer: Buffer,
  sheetName?: string,
): unknown[][] {
  const isExcelBinary =
    buffer.length >= 2 &&
    ((buffer[0] === 0x50 && buffer[1] === 0x4b) || // .xlsx (PK ZIP)
      (buffer[0] === 0xd0 && buffer[1] === 0xcf)); // .xls (OLE2)

  const workbook = isExcelBinary
    ? XLSX.read(buffer, { type: 'buffer' })
    : XLSX.read(buffer.toString('utf8').replace(/^\uFEFF/, ''), {
        type: 'string',
        codepage: 65001,
      });

  const targetSheetName =
    sheetName && workbook.SheetNames.includes(sheetName)
      ? sheetName
      : workbook.SheetNames[0];

  if (!targetSheetName) {
    throw new AppError(400, 'No worksheet found in the uploaded file or sheet.');
  }

  const worksheet = workbook.Sheets[targetSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (!matrix.length) {
    throw new AppError(400, 'The selected sheet is empty.');
  }

  return matrix;
}