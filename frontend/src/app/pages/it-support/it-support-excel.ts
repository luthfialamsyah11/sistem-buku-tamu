import * as ExcelJS from 'exceljs';
import { ItSupport, ItSupportStatus } from '../../core/models';

export interface ItSupportExportOptions {
  items: ItSupport[];
  category: 'all' | 'hardware' | 'software';
  statusLabel: string;
  startDate: string;
  endDate: string;
  adminName: string;
  adminNip: string;
  fileName: string;
}

const THIN_BORDER_COLOR = 'FFD1D5DB';

function fullBorder(color = THIN_BORDER_COLOR, style: ExcelJS.BorderStyle = 'thin'): Partial<ExcelJS.Borders> {
  const edge = { style, color: { argb: color } };
  return { top: edge, left: edge, bottom: edge, right: edge };
}

function solidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function safeExcelText(value: string | null | undefined, fallback = '-'): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  if (/^[=+\-@]/.test(trimmed)) {
    return ` ${trimmed}`;
  }
  return trimmed;
}

function formatDateDMY(d: Date | string | null | undefined): string {
  if (!d) return '-';
  if (typeof d === 'string') {
    const trimmed = d.trim();
    if (!trimmed) return '-';
    if (trimmed.includes('T')) {
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        const day = String(parsed.getDate()).padStart(2, '0');
        const month = String(parsed.getMonth() + 1).padStart(2, '0');
        const year = parsed.getFullYear();
        return `${day}/${month}/${year}`;
      }
    }
    const parts = trimmed.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = parts[1].padStart(2, '0');
      const day = parts[2].padStart(2, '0');
      return `${day}/${month}/${year}`;
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const day = String(parsed.getDate()).padStart(2, '0');
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const year = parsed.getFullYear();
      return `${day}/${month}/${year}`;
    }
    return trimmed;
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function statusBadge(status: ItSupportStatus): { label: string; fill: string; text: string } {
  switch (status) {
    case 'pending':
      return { label: 'Menunggu', fill: 'FFFEF9C3', text: 'FFA16207' };
    case 'in_progress':
      return { label: 'Sedang Diproses', fill: 'FFDBEAFE', text: 'FF1D4ED8' };
    case 'resolved':
      return { label: 'Selesai', fill: 'FFDCFCE7', text: 'FF15803D' };
    case 'rejected':
      return { label: 'Ditolak', fill: 'FFFEE2E2', text: 'FFB91C1C' };
  }
}

function estimateRowHeight(item: ItSupport): number {
  const complaintLines = Math.ceil((item.complaint?.length || 1) / 38);
  const damageLines = Math.ceil((item.damage_type?.length || 1) / 24);
  const deptLines = Math.ceil((item.department?.length || 1) / 20);
  const handlerLines = Math.ceil((item.handled_by?.length || 1) / 20);
  const maxLines = Math.max(1, complaintLines, damageLines, deptLines, handlerLines);
  return Math.max(24, maxLines * 16 + 8);
}

const COLUMN_COUNT = 11;
const LAST_COL = 'K';

function buildSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  roleMode: 'all' | 'hardware' | 'software',
  items: ItSupport[],
  options: ItSupportExportOptions,
) {
  const headerGreen = 'FF166534';
  const tabColor = roleMode === 'software' ? 'FF4338CA' : roleMode === 'hardware' ? 'FF0F766E' : 'FF166534';

  const ws = wb.addWorksheet(sheetName, {
    properties: {
      tabColor: { argb: tabColor },
      defaultRowHeight: 22,
    },
    views: [{ showGridLines: true }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:5',
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  ws.columns = [
    { key: 'no', width: 6 },
    { key: 'ticket', width: 14 },
    { key: 'date', width: 15 },
    { key: 'name', width: 22 },
    { key: 'phone', width: 18 },
    { key: 'department', width: 20 },
    { key: 'category', width: 14 },
    { key: 'damage', width: 24 },
    { key: 'complaint', width: 38 },
    { key: 'handler', width: 22 },
    { key: 'status', width: 18 },
  ];

  const periodText =
    options.startDate || options.endDate
      ? `${options.startDate ? formatDateDMY(options.startDate) : 'Awal'} s/d ${options.endDate ? formatDateDMY(options.endDate) : 'Sekarang'}`
      : 'Semua s/d Semua';

  const roleLabel =
    roleMode === 'all'
      ? 'Hardware & Software'
      : roleMode === 'hardware'
      ? 'Hardware'
      : 'Software';

  ws.mergeCells(`A1:${LAST_COL}1`);
  const r1 = ws.getRow(1);
  r1.height = 26;
  const c1 = ws.getCell('A1');
  c1.value = 'PERUMDAM TIRTA TARUM KARAWANG';
  c1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF000000' } };
  c1.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A2:${LAST_COL}2`);
  const r2 = ws.getRow(2);
  r2.height = 22;
  const c2 = ws.getCell('A2');
  c2.value = title;
  c2.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1F2937' } };
  c2.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A3:${LAST_COL}3`);
  const r3 = ws.getRow(3);
  r3.height = 20;
  const c3 = ws.getCell('A3');
  c3.value = `${roleLabel} | Filter: ${options.statusLabel} | Periode: ${periodText}`;
  c3.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF4B5563' } };
  c3.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(4).height = 10;

  const headers = [
    'No',
    'ID Tiket',
    'Tanggal Lapor',
    'Nama Pelapor',
    'No. Telepon / WA',
    'Departemen',
    'Kategori',
    'Jenis Kerusakan',
    'Rincian Keluhan',
    'Dikerjakan Oleh',
    'Status Penanganan',
  ];

  const headerRow = ws.getRow(5);
  headerRow.height = 28;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = solidFill(headerGreen);
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = fullBorder('FF14532D');
  });

  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: COLUMN_COUNT } };

  let currentRow = 6;

  if (items.length === 0) {
    ws.mergeCells(`A${currentRow}:${LAST_COL}${currentRow}`);
    const emptyRow = ws.getRow(currentRow);
    emptyRow.height = 32;
    const emptyCell = ws.getCell(`A${currentRow}`);
    emptyCell.value = 'Tidak ada data komplain yang sesuai dengan filter.';
    emptyCell.font = { name: 'Calibri', size: 10.5, italic: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 1; c <= COLUMN_COUNT; c++) {
      const cell = ws.getCell(currentRow, c);
      cell.fill = solidFill('FFF9FAFB');
      cell.border = fullBorder();
    }
    currentRow++;
  } else {
    items.forEach((item, index) => {
      const row = ws.getRow(currentRow);
      const isEven = index % 2 === 1;
      const baseFill = isEven ? 'FFF9FAFB' : 'FFFFFFFF';
      row.height = estimateRowHeight(item);

      const st = statusBadge(item.status);
      const isHw = item.category === 'hardware';

      const values: (string | number)[] = [
        index + 1,
        `IT-${String(item.id).padStart(4, '0')}`,
        formatDateDMY(item.report_date),
        safeExcelText(item.reporter_name),
        safeExcelText(item.reporter_phone),
        safeExcelText(item.department),
        isHw ? 'HARDWARE' : 'SOFTWARE',
        safeExcelText(item.damage_type),
        safeExcelText(item.complaint),
        safeExcelText(item.handled_by),
        st.label,
      ];

      values.forEach((val, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        cell.value = val;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };
        cell.fill = solidFill(baseFill);
        cell.border = fullBorder();
      });

      row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(2).font = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };

      row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(4).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      row.getCell(4).font = { name: 'Calibri', size: 10, bold: false, color: { argb: 'FF000000' } };

      row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
      row.getCell(5).numFmt = '@';

      row.getCell(6).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const catCell = row.getCell(7);
      catCell.alignment = { horizontal: 'center', vertical: 'middle' };
      catCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };

      row.getCell(8).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      row.getCell(9).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const handlerCell = row.getCell(10);
      handlerCell.alignment = {
        horizontal: item.handled_by?.trim() ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true,
      };

      const stCell = row.getCell(11);
      stCell.alignment = { horizontal: 'center', vertical: 'middle' };
      stCell.fill = solidFill(st.fill);
      stCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: st.text } };

      currentRow++;
    });
  }

  const totalRow = ws.getRow(currentRow);
  totalRow.height = 24;
  ws.mergeCells(`A${currentRow}:G${currentRow}`);
  ws.mergeCells(`H${currentRow}:${LAST_COL}${currentRow}`);

  for (let c = 1; c <= COLUMN_COUNT; c++) {
    const cell = ws.getCell(currentRow, c);
    cell.fill = solidFill('FFF3F4F6');
    cell.border = {
      top: { style: 'thin', color: { argb: headerGreen } },
      bottom: { style: 'double', color: { argb: headerGreen } },
      left: { style: 'thin', color: { argb: THIN_BORDER_COLOR } },
      right: { style: 'thin', color: { argb: THIN_BORDER_COLOR } },
    };
  }

  const totalLbl = ws.getCell(`A${currentRow}`);
  totalLbl.value = 'TOTAL DATA KOMPLAIN:';
  totalLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
  totalLbl.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };

  const resolvedCount = items.filter((i) => i.status === 'resolved').length;
  const inProgressCount = items.filter((i) => i.status === 'in_progress').length;
  const pendingCount = items.filter((i) => i.status === 'pending').length;

  const totalVal = ws.getCell(`H${currentRow}`);
  totalVal.value = `${items.length} Data  (Selesai: ${resolvedCount} | Diproses: ${inProgressCount} | Menunggu: ${pendingCount})`;
  totalVal.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
  totalVal.alignment = { horizontal: 'center', vertical: 'middle' };
}

export async function exportItSupportToExcel(options: ItSupportExportOptions): Promise<void> {
  const WorkbookCtor =
    (ExcelJS as unknown as { default?: typeof ExcelJS }).default?.Workbook ?? ExcelJS.Workbook;
  const wb = new WorkbookCtor();
  wb.creator = options.adminName || 'Admin IT Support';
  wb.created = new Date();
  wb.modified = new Date();

  if (options.category === 'all') {
    const hardwareItems = options.items.filter((i) => i.category === 'hardware');
    const softwareItems = options.items.filter((i) => i.category === 'software');

    buildSheet(
      wb,
      'Semua Data',
      'LAPORAN IT SUPPORT',
      'all',
      options.items,
      options,
    );

    buildSheet(
      wb,
      'Hardware',
      'LAPORAN IT SUPPORT',
      'hardware',
      hardwareItems,
      options,
    );

    buildSheet(
      wb,
      'Software',
      'LAPORAN IT SUPPORT',
      'software',
      softwareItems,
      options,
    );
  } else if (options.category === 'hardware') {
    buildSheet(
      wb,
      'Hardware',
      'LAPORAN IT SUPPORT',
      'hardware',
      options.items,
      options,
    );
  } else {
    buildSheet(
      wb,
      'Software',
      'LAPORAN IT SUPPORT',
      'software',
      options.items,
      options,
    );
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
