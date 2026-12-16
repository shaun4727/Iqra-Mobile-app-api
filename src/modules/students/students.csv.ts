import { AppError } from '../../utils/app-error.js';

export interface ParsedStudentCsvRow {
  rowNumber: number;
  rollNumber: number;
  nameBn: string;
  nameEn: string;
  guardianPhone: string;
  guardianNameBn: string;
  guardianNameEn: string;
  guardianRelation: string | null;
  dob: Date | null;
  birthRegNo: string | null;
  bloodGroup: string | null;
  addressBn: string | null;
  addressEn: string | null;
  phone: string | null;
}

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

export function normalizeDigitsToEnglish(input: string): string {
  return input
    .trim()
    .replace(/[০-৯]/g, (ch) => String(BANGLA_DIGITS.indexOf(ch)));
}

export function normalizePhone(raw: string): string {
  const digits = normalizeDigitsToEnglish(raw).replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseOptionalDate(raw: string | undefined): Date | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = normalizeDigitsToEnglish(raw.trim());
  const parsed = new Date(cleaned);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseStudentsCsvBuffer(buffer: Buffer): {
  headers: string[];
  rawRows: Array<{ rowNumber: number; values: Record<string, string> }>;
} {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new AppError(400, 'CSV file must contain a header row and at least one student row.');
  }

  const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = parseCsvLine(lines[0], delimiter).map((h) => h.trim());

  const rawRows: Array<{ rowNumber: number; values: Record<string, string> }> = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i], delimiter);
    const values: Record<string, string> = {};
    headers.forEach((header, idx) => {
      values[header] = (cells[idx] ?? '').trim();
    });
    rawRows.push({ rowNumber: i + 1, values });
  }

  return { headers, rawRows };
}

export function validateAndMapCsvRow(
  rowNumber: number,
  values: Record<string, string>,
): { ok: true; data: ParsedStudentCsvRow } | { ok: false; error: string } {
  const rollRaw = normalizeDigitsToEnglish(values.roll ?? values.rollNumber ?? '');
  const rollNumber = Number.parseInt(rollRaw, 10);
  if (!rollRaw || !Number.isInteger(rollNumber) || rollNumber <= 0) {
    return { ok: false, error: `Row ${rowNumber}: Invalid or missing roll number ("${values.roll ?? ''}").` };
  }

  const nameBn = (values.nameBn ?? '').trim();
  const nameEn = (values.nameEn ?? '').trim();
  if (!nameBn && !nameEn) {
    return { ok: false, error: `Row ${rowNumber}: Either nameBn or nameEn is required.` };
  }

  const guardianPhone = normalizePhone(values.guardianPhone ?? '');
  if (guardianPhone.length < 10) {
    return {
      ok: false,
      error: `Row ${rowNumber}: Valid guardianPhone is required ("${values.guardianPhone ?? ''}").`,
    };
  }

  const guardianNameBn = (values.guardianNameBn ?? '').trim() || 'অভিভাবক';
  const guardianNameEn = (values.guardianNameEn ?? '').trim() || guardianNameBn || 'Guardian';
  const finalNameBn = nameBn || nameEn;
  const finalNameEn = nameEn || nameBn;

  const phoneClean = values.phone ? normalizePhone(values.phone) : '';

  return {
    ok: true,
    data: {
      rowNumber,
      rollNumber,
      nameBn: finalNameBn,
      nameEn: finalNameEn,
      guardianPhone,
      guardianNameBn,
      guardianNameEn,
      guardianRelation: (values.guardianRelation ?? '').trim() || null,
      dob: parseOptionalDate(values.dob),
      birthRegNo: (values.birthRegNo ?? '').trim() || null,
      bloodGroup: (values.bloodGroup ?? '').trim() || null,
      addressBn: (values.addressBn ?? '').trim() || null,
      addressEn: (values.addressEn ?? '').trim() || null,
      phone: phoneClean.length >= 10 ? phoneClean : null,
    },
  };
}