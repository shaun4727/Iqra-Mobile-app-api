import ExcelJS from 'exceljs';

export interface ExportSubjectMeta {
  subjectId: string;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  passMarks: number;
}

export interface ExportStudentRow {
  studentId: string;
  studentCode: string;
  rollNumber: number | null;
  nameBn: string;
  nameEn: string;
  marksBySubjectId: Record<
    string,
    {
      marksObtained: number;
      letterGrade: string;
      gradePoint: number;
      isPassed: boolean;
    }
  >;
  totalMarks: number;
  gpa: number;
  letterGrade: string;
  isPassed: boolean;
  meritRank: number | null;
}

export async function buildExamResultExcelBuffer(params: {
  institutionNameBn: string;
  examNameBn: string;
  sessionName: string;
  classNameBn: string;
  subjects: ExportSubjectMeta[];
  rows: ExportStudentRow[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Result Sheet');

  const totalColumns = 4 + params.subjects.length + 4;

  // Title Block
  sheet.mergeCells(1, 1, 1, totalColumns);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${params.institutionNameBn} — ${params.examNameBn}`;
  titleCell.font = { bold: true, size: 14 };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(2, 1, 2, totalColumns);
  const subTitleCell = sheet.getCell(2, 1);
  subTitleCell.value = `সেশন: ${params.sessionName} | শ্রেণি: ${params.classNameBn}`;
  subTitleCell.font = { size: 11 };
  subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Row 3: Full Marks Row
  const fullMarksRowValues: Array<string | number> = [
    'পূর্ণমান',
    '',
    '',
    '',
    ...params.subjects.map((s) => s.fullMarks),
    '',
    '',
    '',
    '',
  ];
  const fullMarksRow = sheet.addRow(fullMarksRowValues);
  fullMarksRow.font = { bold: true };

  // Row 4: Column Headers
  const headers = [
    'রোল',
    'আইডি',
    'শিক্ষার্থীর নাম (বাংলা)',
    'শিক্ষার্থীর নাম (ইংরেজি)',
    ...params.subjects.map((s) => s.nameBn || s.nameEn),
    'মোট নম্বর',
    'GPA',
    'গ্রেড',
    'মেধাক্রম',
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE8EEF5' },
    };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  // Student Rows
  for (const row of params.rows) {
    const subjectMarks = params.subjects.map((sub) => {
      const m = row.marksBySubjectId[sub.subjectId];
      return m ? m.marksObtained : 0;
    });

    const dataRow = sheet.addRow([
      row.rollNumber ?? '-',
      row.studentCode,
      row.nameBn,
      row.nameEn,
      ...subjectMarks,
      row.totalMarks,
      row.gpa.toFixed(2),
      row.letterGrade,
      row.isPassed && row.meritRank !== null ? row.meritRank : 'Fail',
    ]);

    dataRow.eachCell((cell, colNumber) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
      if (colNumber !== 3 && colNumber !== 4) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      }
    });
  }

  sheet.columns.forEach((col, idx) => {
    if (idx === 2 || idx === 3) {
      col.width = 24;
    } else {
      col.width = 14;
    }
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}