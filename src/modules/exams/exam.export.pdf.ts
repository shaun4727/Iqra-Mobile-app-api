import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { ExportStudentRow, ExportSubjectMeta } from './exam.export.excel.js';

export type PdfTemplateType = 'tabulation' | 'marksheet';

function resolveBengaliFontPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'assets/fonts/NotoSansBengali-Regular.ttf'),
    path.resolve(process.cwd(), 'src/assets/fonts/NotoSansBengali-Regular.ttf'),
    '/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf',
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function attachBengaliFont(doc: InstanceType<typeof PDFDocument>): string {
  const fontPath = resolveBengaliFontPath();
  if (fontPath) {
    doc.registerFont('BanglaFont', fontPath);
    doc.font('BanglaFont');
    return 'BanglaFont';
  }
  doc.font('Helvetica');
  return 'Helvetica';
}

function drawTabulationPages(
  doc: InstanceType<typeof PDFDocument>,
  fontName: string,
  params: {
    institutionNameBn: string;
    institutionAddressBn: string | null;
    examNameBn: string;
    sessionName: string;
    classNameBn: string;
    subjects: ExportSubjectMeta[];
    rows: ExportStudentRow[];
  },
) {
  const margin = 28;
  const pageWidth = doc.page.width - margin * 2;

  doc.font(fontName).fontSize(14).text(params.institutionNameBn, { align: 'center' });
  if (params.institutionAddressBn) {
    doc.fontSize(9).text(params.institutionAddressBn, { align: 'center' });
  }
  doc.fontSize(11).text(
    `${params.examNameBn} — ফলাফল ট্যাবুলেশন শিট (সেশন: ${params.sessionName}, শ্রেণি: ${params.classNameBn})`,
    { align: 'center' },
  );
  doc.moveDown(0.6);

  const fixedCols = [
    { label: 'রোল', width: 34 },
    { label: 'নাম', width: 110 },
  ];
  const summaryCols = [
    { label: 'মোট', width: 42 },
    { label: 'GPA', width: 38 },
    { label: 'গ্রেড', width: 36 },
    { label: 'র‍্যাংক', width: 38 },
  ];

  const fixedAndSummaryWidth =
    fixedCols.reduce((a, b) => a + b.width, 0) +
    summaryCols.reduce((a, b) => a + b.width, 0);

  const subjectAreaWidth = Math.max(120, pageWidth - fixedAndSummaryWidth);
  const subColWidth =
    params.subjects.length > 0 ? subjectAreaWidth / params.subjects.length : 40;

  const columns = [
    ...fixedCols,
    ...params.subjects.map((s) => ({
      label: s.nameBn || s.nameEn,
      width: subColWidth,
    })),
    ...summaryCols,
  ];

  let y = doc.y;
  const rowHeight = 20;

  const drawTableHeader = (currentY: number) => {
    let x = margin;
    doc.font(fontName).fontSize(8);
    for (const col of columns) {
      doc.rect(x, currentY, col.width, rowHeight).stroke();
      doc.text(col.label, x + 2, currentY + 5, {
        width: col.width - 4,
        align: 'center',
        ellipsis: true,
      });
      x += col.width;
    }
    return currentY + rowHeight;
  };

  y = drawTableHeader(y);

  for (const row of params.rows) {
    if (y + rowHeight > doc.page.height - margin - 24) {
      doc.addPage();
      y = drawTableHeader(margin);
    }

    const values = [
      String(row.rollNumber ?? '-'),
      row.nameBn || row.nameEn,
      ...params.subjects.map((s) => String(row.marksBySubjectId[s.subjectId]?.marksObtained ?? 0)),
      String(row.totalMarks),
      row.gpa.toFixed(2),
      row.letterGrade,
      row.isPassed && row.meritRank !== null ? String(row.meritRank) : 'F',
    ];

    let x = margin;
    doc.font(fontName).fontSize(8);
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      doc.rect(x, y, col.width, rowHeight).stroke();
      doc.text(values[i] ?? '', x + 2, y + 5, {
        width: col.width - 4,
        align: i === 1 ? 'left' : 'center',
        ellipsis: true,
      });
      x += col.width;
    }
    y += rowHeight;
  }

  // Signature Footer
  const footerY = Math.min(y + 34, doc.page.height - margin - 20);
  doc.font(fontName).fontSize(9);
  doc.text('শ্রেণিশিক্ষকের স্বাক্ষর', margin + 20, footerY, { width: 150, align: 'center' });
  doc.text('প্রধান শিক্ষকের স্বাক্ষর', doc.page.width - margin - 170, footerY, {
    width: 150,
    align: 'center',
  });
}

function drawIndividualMarksheetPages(
  doc: InstanceType<typeof PDFDocument>,
  fontName: string,
  params: {
    institutionNameBn: string;
    institutionAddressBn: string | null;
    examNameBn: string;
    sessionName: string;
    classNameBn: string;
    subjects: ExportSubjectMeta[];
    rows: ExportStudentRow[];
  },
) {
  const margin = 36;
  const contentWidth = doc.page.width - margin * 2;

  params.rows.forEach((student, idx) => {
    if (idx > 0) {
      doc.addPage();
    }

    doc.rect(margin - 8, margin - 8, contentWidth + 16, doc.page.height - margin * 2 + 16).stroke();

    doc.font(fontName).fontSize(16).text(params.institutionNameBn, { align: 'center' });
    if (params.institutionAddressBn) {
      doc.fontSize(9).text(params.institutionAddressBn, { align: 'center' });
    }
    doc.moveDown(0.3);
    doc.fontSize(12).text(`অ্যাকাডেমিক মার্কশিট — ${params.examNameBn}`, { align: 'center' });
    doc.moveDown(0.8);

    // Student Info Box
    doc.fontSize(10);
    doc.text(
      `শিক্ষার্থীর নাম: ${student.nameBn} (${student.nameEn})    |    আইডি: ${student.studentCode}`,
    );
    doc.moveDown(0.3);
    doc.text(
      `সেশন: ${params.sessionName}    |    শ্রেণি: ${params.classNameBn}    |    রোল: ${student.rollNumber ?? '-'}`,
    );
    doc.moveDown(0.8);

    // Subject Table
    const tableCols = [
      { label: 'বিষয়', width: contentWidth * 0.36 },
      { label: 'পূর্ণমান', width: contentWidth * 0.14 },
      { label: 'পাস নম্বর', width: contentWidth * 0.14 },
      { label: 'প্রাপ্ত নম্বর', width: contentWidth * 0.14 },
      { label: 'গ্রেড', width: contentWidth * 0.11 },
      { label: 'GP', width: contentWidth * 0.11 },
    ];

    let y = doc.y;
    const h = 22;
    let x = margin;

    doc.font(fontName).fontSize(9);
    for (const col of tableCols) {
      doc.rect(x, y, col.width, h).stroke();
      doc.text(col.label, x + 4, y + 6, { width: col.width - 8, align: 'center' });
      x += col.width;
    }
    y += h;

    for (const sub of params.subjects) {
      const mark = student.marksBySubjectId[sub.subjectId];
      const cells = [
        sub.nameBn || sub.nameEn,
        String(sub.fullMarks),
        String(sub.passMarks),
        String(mark ? mark.marksObtained : 0),
        mark ? mark.letterGrade : 'F',
        mark ? mark.gradePoint.toFixed(2) : '0.00',
      ];

      x = margin;
      for (let i = 0; i < tableCols.length; i++) {
        const col = tableCols[i];
        doc.rect(x, y, col.width, h).stroke();
        doc.text(cells[i] ?? '', x + 4, y + 6, {
          width: col.width - 8,
          align: i === 0 ? 'left' : 'center',
        });
        x += col.width;
      }
      y += h;
    }

    doc.moveDown(1);
    doc.font(fontName).fontSize(10);
    const rankLabel =
      student.isPassed && student.meritRank !== null ? String(student.meritRank) : 'প্রযোজ্য নয়';
    const statusLabel = student.isPassed ? 'উত্তীর্ণ (PASS)' : 'অনুত্তীর্ণ (FAIL)';

    doc.text(
      `মোট নম্বর: ${student.totalMarks}    |    GPA: ${student.gpa.toFixed(2)}    |    গ্রেড: ${student.letterGrade}    |    মেধাক্রম: ${rankLabel}`,
    );
    doc.moveDown(0.3);
    doc.text(`ফলাফলের অবস্থা: ${statusLabel}`);

    const sigY = doc.page.height - margin - 45;
    doc.fontSize(9);
    doc.text('শ্রেণিশিক্ষকের স্বাক্ষর', margin + 15, sigY, { width: 160, align: 'center' });
    doc.text('প্রধান শিক্ষকের স্বাক্ষর', doc.page.width - margin - 175, sigY, {
      width: 160,
      align: 'center',
    });
  });
}

export async function buildExamResultPdfBuffer(params: {
  template: PdfTemplateType;
  institutionNameBn: string;
  institutionAddressBn: string | null;
  examNameBn: string;
  sessionName: string;
  classNameBn: string;
  subjects: ExportSubjectMeta[];
  rows: ExportStudentRow[];
}): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const layout = params.template === 'tabulation' ? 'landscape' : 'portrait';
    const doc = new PDFDocument({ size: 'A4', layout, margin: 28 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err:Error) => reject(err));

    const fontName = attachBengaliFont(doc);

    if (params.template === 'tabulation') {
      drawTabulationPages(doc, fontName, params);
    } else {
      drawIndividualMarksheetPages(doc, fontName, params);
    }

    doc.end();
  });
}