import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { earningsCells, type EarningsReport } from './driver-portal';

/** Week, Month or Year earnings PDF: the same period, rows and totals the driver sees on screen. */
export function buildDriverPeriodPdf(report: EarningsReport, driverName: string): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: false }), cells = earningsCells(report);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('MY FLORIDA NEMT - Driver Earnings', 40, 48);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`Driver: ${driverName || 'Not recorded'}`, 40, 66);
  doc.text(`${report.period === 'weekly' ? 'Week' : report.period === 'monthly' ? 'Month' : 'Year'}: ${report.caption.replace('–', '-')} (${report.from} to ${report.to})`, 40, 80);
  autoTable(doc, {
    startY: 94, head: [cells.head], body: cells.body.length ? cells.body : [['No completed assignments in this period', '', '', '', '', '']], foot: [cells.foot], showFoot: 'lastPage',
    theme: 'grid', styles: { fontSize: 9, cellPadding: 4, lineColor: [150, 165, 185], lineWidth: 0.5, textColor: [20, 30, 45] },
    headStyles: { fillColor: [19, 51, 90], textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: [243, 247, 251], textColor: [19, 51, 90], fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });
  return doc;
}
export const driverPeriodPdfName = (report: EarningsReport) => `driver-earnings-${report.period}-${report.from}-to-${report.to}.pdf`;
