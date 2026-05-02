import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface ExportColumn {
  header: string;
  key: string;
  width?: number;
}

export interface ExportSheet {
  name: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
}

// ─── Excel Export ────────────────────────────────────────────────────────────

export function exportToExcel(sheets: ExportSheet[], filename: string) {
  const wb = XLSX.utils.book_new();

  for (const sheet of sheets) {
    const header = sheet.columns.map((c) => c.header);
    const data = sheet.rows.map((row) =>
      sheet.columns.map((c) => {
        const v = row[c.key];
        return v ?? "";
      })
    );

    const ws = XLSX.utils.aoa_to_sheet([header, ...data]);

    // Column widths
    ws["!cols"] = sheet.columns.map((c) => ({ wch: c.width ?? 20 }));

    // Style header row bold (xlsx lite approach — set bold via cell format)
    const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c: C });
      if (!ws[addr]) continue;
      ws[addr].s = { font: { bold: true }, fill: { fgColor: { rgb: "1E3A5F" } } };
    }

    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }

  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ─── PDF Export ──────────────────────────────────────────────────────────────

const PRIMARY = [30, 58, 95] as [number, number, number];
const LIGHT_GRAY = [248, 249, 250] as [number, number, number];
const MID_GRAY = [100, 116, 139] as [number, number, number];

export interface PDFSection {
  title?: string;
  columns: { header: string; dataKey: string; width?: number }[];
  rows: Record<string, unknown>[];
}

export function exportToPDF(
  sections: PDFSection[],
  {
    title,
    subtitle,
    filename,
    meta = [],
  }: { title: string; subtitle?: string; filename: string; meta?: { label: string; value: string }[] }
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const pageW = doc.internal.pageSize.getWidth();
  let y = 0;

  // ── Header band ──────────────────────────────────────────
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, pageW, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("CapEx Control", 10, 9);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Budget Management Platform", 10, 15);

  // Report title (right-aligned in header)
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(title, pageW - 10, 9, { align: "right" });

  if (subtitle) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(subtitle, pageW - 10, 15, { align: "right" });
  }

  y = 28;

  // ── Meta row ─────────────────────────────────────────────
  if (meta.length > 0) {
    doc.setTextColor(...MID_GRAY);
    doc.setFontSize(8);
    const generated = `Generated: ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`;
    const allMeta = [...meta, { label: "Generated", value: generated }];
    const colW = (pageW - 20) / allMeta.length;
    allMeta.forEach(({ label, value }, i) => {
      const x = 10 + i * colW;
      doc.setFont("helvetica", "bold");
      doc.text(label, x, y);
      doc.setFont("helvetica", "normal");
      doc.text(value, x, y + 5);
    });
    y += 14;
  }

  // ── Sections ─────────────────────────────────────────────
  for (const section of sections) {
    if (section.title) {
      doc.setTextColor(...PRIMARY);
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.text(section.title, 10, y);
      y += 5;
    }

    autoTable(doc, {
      startY: y,
      head: [section.columns.map((c) => c.header)],
      body: section.rows.map((row) => section.columns.map((c) => String(row[c.dataKey] ?? ""))),
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [30, 30, 30],
        lineColor: [220, 220, 220],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: PRIMARY,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: LIGHT_GRAY,
      },
      columnStyles: section.columns.reduce(
        (acc, c, i) => {
          if (c.width) acc[i] = { cellWidth: c.width };
          return acc;
        },
        {} as Record<number, { cellWidth: number }>
      ),
      didDrawPage: (data) => {
        // Footer on each page
        const pageCount = doc.getNumberOfPages();
        doc.setFontSize(7);
        doc.setTextColor(...MID_GRAY);
        doc.text(
          `Page ${data.pageNumber} of ${pageCount} · CONFIDENTIAL`,
          pageW / 2,
          doc.internal.pageSize.getHeight() - 5,
          { align: "center" }
        );
      },
      margin: { left: 10, right: 10 },
    });

    y = (doc as any).lastAutoTable.finalY + 10;
  }

  doc.save(`${filename}.pdf`);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function formatMoney(n: number | null | undefined): string {
  if (n == null) return "$0.00";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export function formatPct(n: number | null | undefined): string {
  if (n == null) return "0%";
  return `${Math.round(n)}%`;
}
