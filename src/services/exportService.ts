import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { Company } from '../types/wms';

export interface ExportColumn {
  header: string;
  key: string;
}

function getCompanyInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function drawCompanyLetterhead(
  doc: jsPDF,
  company: Company | undefined,
  docTitle: string,
  subtitleRight: string,
  height = 88
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const companyName = company?.name || 'VaultWMS Enterprise';
  const addressLine = [company?.address, company?.city, company?.country].filter(Boolean).join(', ');
  const contactLine = [company?.phone ? `Tel: ${company.phone}` : '', company?.email || '']
    .filter(Boolean)
    .join('  •  ');

  // Deep navy executive header background
  doc.setFillColor(15, 30, 54);
  doc.rect(0, 0, pageWidth, height, 'F');

  // Subtle decorative right panel tint
  doc.setFillColor(23, 45, 79);
  doc.rect(pageWidth - 220, 0, 220, height, 'F');

  // Emerald + indigo accent stripe along bottom of header
  doc.setFillColor(16, 185, 129);
  doc.rect(0, height, pageWidth * 0.55, 3.5, 'F');
  doc.setFillColor(79, 70, 229);
  doc.rect(pageWidth * 0.55, height, pageWidth * 0.45, 3.5, 'F');

  // Logo frame (52x52 rounded white badge)
  const logoX = 32;
  const logoY = (height - 50) / 2;
  const logoSize = 50;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(logoX, logoY, logoSize, logoSize, 7, 7, 'F');

  let renderedLogo = false;
  if (company?.logoDataUrl) {
    try {
      doc.addImage(
        company.logoDataUrl,
        detectImageFormat(company.logoDataUrl),
        logoX + 3,
        logoY + 3,
        logoSize - 6,
        logoSize - 6,
        undefined,
        'FAST'
      );
      renderedLogo = true;
    } catch {
      renderedLogo = false;
    }
  }
  if (!renderedLogo) {
    doc.setFillColor(37, 99, 235);
    doc.roundedRect(logoX + 4, logoY + 4, logoSize - 8, logoSize - 8, 5, 5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text(getCompanyInitials(companyName), logoX + logoSize / 2, logoY + logoSize / 2 + 6, {
      align: 'center',
    });
  }

  // Company Name, Address & Contact
  const textX = logoX + logoSize + 14;
  const maxTextWidth = pageWidth - textX - 225;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  const nameLines = doc.splitTextToSize(companyName, Math.max(160, maxTextWidth));
  doc.text(nameLines[0], textX, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  if (addressLine) {
    const addrLines = doc.splitTextToSize(addressLine, Math.max(160, maxTextWidth));
    doc.text(addrLines.slice(0, 2), textX, 46);
  }
  if (contactLine) {
    doc.setTextColor(148, 163, 184);
    doc.text(contactLine, textX, 66);
  }

  // Right-side document title & receipt meta
  doc.setTextColor(110, 231, 183);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('OFFICIAL WAREHOUSE DOCUMENT', pageWidth - 32, 26, { align: 'right' });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(docTitle, pageWidth - 32, 44, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(subtitleRight, pageWidth - 32, 62, { align: 'right' });

  return height + 18;
}

export function exportTableToExcel(
  title: string,
  columns: ExportColumn[],
  rows: Record<string, string | number>[]
): void {
  const worksheetData = [
    columns.map((c) => c.header),
    ...rows.map((row) => columns.map((c) => row[c.key] ?? '')),
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(worksheetData);
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31));
  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `${safeName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportTableToPdf(
  company: Company | undefined,
  title: string,
  subtitle: string,
  columns: ExportColumn[],
  rows: Record<string, string | number>[],
  totalsSummary?: { label: string; value: string }[]
): void {
  const doc = new jsPDF({
    orientation: columns.length > 6 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = drawCompanyLetterhead(doc, company, title, `Generated: ${new Date().toLocaleString()}`, 80);

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(subtitle, 32, y + 6);

  autoTable(doc, {
    startY: y + 18,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) => columns.map((c) => String(row[c.key] ?? ''))),
    styles: { fontSize: 8.2, cellPadding: 4.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [23, 45, 79], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 32, right: 32 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;

  if (totalsSummary && totalsSummary.length > 0) {
    let ty = finalY + 20;
    const boxW = 240;
    const boxH = totalsSummary.length * 17 + 14;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(pageWidth - 32 - boxW, ty - 12, boxW, boxH, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    for (const item of totalsSummary) {
      doc.setTextColor(71, 85, 105);
      doc.text(`${item.label}:`, pageWidth - 32 - boxW + 10, ty + 2);
      doc.setTextColor(15, 30, 54);
      doc.text(item.value, pageWidth - 42, ty + 2, { align: 'right' });
      ty += 17;
    }
  }

  // Authorized Signature footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(203, 213, 225);
  doc.line(32, pageHeight - 50, 185, pageHeight - 50);
  doc.line(pageWidth - 185, pageHeight - 50, pageWidth - 32, pageHeight - 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Prepared By', 32, pageHeight - 36);
  doc.text('Authorized Signature', pageWidth - 32, pageHeight - 36, { align: 'right' });

  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export interface PartySupplierHeader {
  partyName: string;
  partyCode?: string;
  partyPhone?: string;
  supplierName?: string;
}

export interface ReceiptDocumentPayload {
  company: Company | undefined;
  docTitle: string;
  receiptNumber: string;
  dateStr: string;
  partyHeader?: PartySupplierHeader;
  metaFields: { label: string; value: string }[];
  itemColumns: ExportColumn[];
  itemRows: Record<string, string | number>[];
  expenseRows?: { name: string; category: string; amount: string; note: string }[];
  summaryLines: { label: string; value: string }[];
  remarks?: string;
}

export function exportReceiptPdf(payload: ReceiptDocumentPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - 64;

  let y = drawCompanyLetterhead(
    doc,
    payload.company,
    payload.docTitle,
    `${payload.receiptNumber}  |  ${payload.dateStr}`,
    88
  );

  // Highlighted Party & Supplier Banner Card
  if (payload.partyHeader) {
    const hasSupplier = Boolean(payload.partyHeader.supplierName);
    const cardHeight = 48;
    doc.setFillColor(241, 245, 255);
    doc.setDrawColor(199, 210, 254);
    doc.roundedRect(32, y, contentWidth, cardHeight, 6, 6, 'FD');

    // Left accent bar
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(32, y, 5, cardHeight, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(79, 70, 229);
    doc.text('PARTY / GOODS OWNER', 46, y + 15);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 30, 54);
    const partyTitle = payload.partyHeader.partyCode
      ? `${payload.partyHeader.partyName}  (${payload.partyHeader.partyCode})`
      : payload.partyHeader.partyName;
    doc.text(partyTitle, 46, y + 31);

    if (payload.partyHeader.partyPhone) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      doc.text(`Phone: ${payload.partyHeader.partyPhone}`, 46, y + 43);
    }

    if (hasSupplier && payload.partyHeader.supplierName) {
      const supX = pageWidth / 2 + 12;
      doc.setDrawColor(203, 213, 225);
      doc.line(pageWidth / 2 - 4, y + 8, pageWidth / 2 - 4, y + cardHeight - 8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(13, 148, 136);
      doc.text('SUPPLIER / VENDOR', supX, y + 15);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 30, 54);
      doc.text(payload.partyHeader.supplierName, supX, y + 32);
    }

    y += cardHeight + 12;
  }

  // Metadata bordered grid
  const half = Math.ceil(payload.metaFields.length / 2);
  const metaH = Math.max(1, half) * 16 + 14;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(32, y, contentWidth, metaH, 5, 5, 'FD');

  let my = y + 16;
  for (let i = 0; i < half; i++) {
    const left = payload.metaFields[i];
    const right = payload.metaFields[i + half];
    if (left) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${left.label}:`, 42, my);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(left.value, 128, my);
    }
    if (right) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${right.label}:`, pageWidth / 2 + 12, my);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(right.value, pageWidth / 2 + 96, my);
    }
    my += 16;
  }
  y += metaH + 14;

  // Items Table
  autoTable(doc, {
    startY: y,
    head: [payload.itemColumns.map((c) => c.header)],
    body: payload.itemRows.map((r) => payload.itemColumns.map((c) => String(r[c.key] ?? ''))),
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [23, 45, 79], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 32, right: 32 },
  });

  let nextY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60) + 16;

  if (payload.expenseRows && payload.expenseRows.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 30, 54);
    doc.text('Expenses / Charges Breakdown', 32, nextY);
    autoTable(doc, {
      startY: nextY + 6,
      head: [['Expense Name', 'Category', 'Allocation / Note', 'Amount']],
      body: payload.expenseRows.map((e) => [e.name, e.category, e.note, e.amount]),
      styles: { fontSize: 8.3, cellPadding: 4.5, textColor: [30, 41, 59] },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
      margin: { left: 32, right: 32 },
    });
    nextY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 50) + 16;
  }

  // Right-aligned Summary Box
  if (payload.summaryLines.length > 0) {
    const boxW = 265;
    const boxH = payload.summaryLines.length * 18 + 14;
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(pageWidth - 32 - boxW, nextY, boxW, boxH, 5, 5, 'FD');

    let sy = nextY + 18;
    payload.summaryLines.forEach((s, idx) => {
      const isLast = idx === payload.summaryLines.length - 1;
      doc.setFont('helvetica', isLast ? 'bold' : 'normal');
      doc.setFontSize(isLast ? 10 : 8.8);
      doc.setTextColor(isLast ? 6 : 51, isLast ? 95 : 65, isLast ? 70 : 85);
      doc.text(s.label, pageWidth - 32 - boxW + 10, sy);
      doc.text(s.value, pageWidth - 42, sy, { align: 'right' });
      sy += 18;
    });
    nextY += boxH + 14;
  }

  if (payload.remarks) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Remarks: ${payload.remarks}`, 32, nextY + 4);
  }

  // Footer with signature lines
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(203, 213, 225);
  doc.line(32, pageHeight - 54, 190, pageHeight - 54);
  doc.line(pageWidth - 190, pageHeight - 54, pageWidth - 32, pageHeight - 54);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Party / Driver Signature', 32, pageHeight - 40);
  doc.text('Warehouse Authorized Signature', pageWidth - 32, pageHeight - 40, { align: 'right' });

  doc.save(`${payload.receiptNumber}.pdf`);
}
