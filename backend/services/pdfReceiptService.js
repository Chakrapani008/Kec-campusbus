import PDFDocument from 'pdfkit';
import { formatIstDate } from '../utils/timeUtils.js';

function formatInr(value) {
  const num = Number(value) || 0;
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateBusFeeReceiptPdfBuffer(receipt) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 80;
    const leftX = 40;
    let y = 40;

    // Outer frame
    doc.lineWidth(2).strokeColor('#111111').rect(leftX - 8, y - 8, pageWidth + 16, 750).stroke();

    // Header banner
    doc.rect(leftX, y, pageWidth, 74).fill('#FFDF00').strokeColor('#111111').lineWidth(2).stroke();

    // Stylized emblem badge
    doc.circle(leftX + 34, y + 37, 22).fill('#111111');
    doc.fillColor('#FFDF00').font('Helvetica-Bold').fontSize(13).text('KEC', leftX + 19, y + 31);

    // College title
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(15).text('KONGU ENGINEERING COLLEGE', leftX + 70, y + 14);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .text('Perundurai, Erode - 638060, Tamil Nadu | Transport Management Office', leftX + 70, y + 34);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('OFFICIAL STUDENT BUS FEE RECEIPT', leftX + 70, y + 50);

    y += 92;

    // Receipt meta strip
    const statusColor =
      receipt.paymentStatus === 'Paid'
        ? '#B9EFA5'
        : receipt.paymentStatus === 'Partially Paid'
          ? '#FFBE76'
          : '#FFA1AD';

    doc.rect(leftX, y, pageWidth, 34).fill('#FAFBF1').strokeColor('#111111').lineWidth(1.5).stroke();
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Receipt No: ${receipt.receiptNumber}`, leftX + 10, y + 11);
    doc.text(`Academic Year: ${receipt.academicYear}`, leftX + 205, y + 11);

    doc.rect(leftX + pageWidth - 125, y + 5, 115, 24).fill(statusColor).strokeColor('#111111').lineWidth(1.5).stroke();
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(receipt.paymentStatus.toUpperCase(), leftX + pageWidth - 120, y + 12, {
        width: 105,
        align: 'center',
      });

    y += 48;

    // Student & Transport Details Grid
    const colMid = leftX + pageWidth / 2 + 8;
    const drawRow = (label, value, xPos, rowY, maxWidth = 230) => {
      doc.fillColor('#444444').font('Helvetica-Bold').fontSize(8.5).text(label.toUpperCase(), xPos, rowY);
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10).text(String(value || '—'), xPos, rowY + 11, {
        width: maxWidth,
      });
    };

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111').text('STUDENT & TRANSPORT DETAILS', leftX, y);
    y += 16;
    doc.moveTo(leftX, y).lineTo(leftX + pageWidth, y).lineWidth(1.5).stroke();
    y += 10;

    drawRow('Student Name', receipt.studentName, leftX, y);
    drawRow('Roll Number', receipt.rollNumber, colMid, y);
    y += 32;

    drawRow('Department', receipt.department, leftX, y);
    drawRow('Year of Study', `Year ${receipt.yearOfStudy}`, colMid, y);
    y += 32;

    drawRow('Bus Number', receipt.busNumber || 'Unassigned', leftX, y);
    drawRow('Route Name', receipt.routeName || 'Unassigned', colMid, y);
    y += 32;

    drawRow('Boarding Point', receipt.boardingPoint || '—', leftX, y);
    drawRow('Payment Date', receipt.paymentDate ? formatIstDate(receipt.paymentDate) : 'Pending', colMid, y);
    y += 38;

    // Fee Breakdown Table
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111').text('FEE & PAYMENT SUMMARY', leftX, y);
    y += 16;

    const rows = [
      ['Total Annual Bus Fee', formatInr(receipt.totalBusFee)],
      ['Verified Amount Paid', formatInr(receipt.amountPaid)],
      ['Remaining Balance', formatInr(receipt.remainingBalance)],
      ['Latest Payment Method', receipt.paymentMethod || '—'],
      ['Latest Transaction ID', receipt.transactionId || '—'],
      ['Payment Status', receipt.paymentStatus],
    ];

    rows.forEach(([label, val], idx) => {
      const bg = idx === 2 ? '#FFDF00' : idx % 2 === 0 ? '#FFFFFF' : '#FAFBF1';
      doc.rect(leftX, y, pageWidth, 24).fill(bg).strokeColor('#111111').lineWidth(1).stroke();
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5).text(label, leftX + 10, y + 7);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(String(val), leftX + 260, y + 7, { width: pageWidth - 270, align: 'right' });
      y += 24;
    });

    y += 20;

    // Payment / Instalment History
    const payments = (receipt.payments || []).filter((p) => p.verified !== false);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111').text('VERIFIED PAYMENT HISTORY', leftX, y);
    y += 16;

    if (payments.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#555555').text('No verified payments recorded yet.', leftX, y);
      y += 24;
    } else {
      doc.rect(leftX, y, pageWidth, 22).fill('#111111');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
      doc.text('DATE', leftX + 8, y + 7);
      doc.text('METHOD', leftX + 115, y + 7);
      doc.text('TRANSACTION ID', leftX + 215, y + 7);
      doc.text('AMOUNT', leftX + pageWidth - 110, y + 7, { width: 100, align: 'right' });
      y += 22;

      payments.slice(-6).forEach((p) => {
        doc.rect(leftX, y, pageWidth, 19).fill('#FFFFFF').strokeColor('#111111').lineWidth(0.8).stroke();
        doc.fillColor('#111111').font('Helvetica').fontSize(8.5);
        doc.text(formatIstDate(p.paymentDate), leftX + 8, y + 5);
        doc.text(p.paymentMethod || '—', leftX + 115, y + 5);
        doc.text(p.transactionId || p.receiptReference || '—', leftX + 215, y + 5, { width: 160 });
        doc
          .font('Helvetica-Bold')
          .text(formatInr(p.amount), leftX + pageWidth - 110, y + 5, { width: 100, align: 'right' });
        y += 19;
      });
      if (payments.length > 6) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#444444')
          .text(`Showing latest 6 of ${payments.length} verified instalments.`, leftX, y + 4);
      }
      y += 14;
    }

    // Footer & Signatory
    const footerY = 710;
    doc.moveTo(leftX, footerY - 12).lineTo(leftX + pageWidth, footerY - 12).lineWidth(1).stroke();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#444444')
      .text(
        'This is an official transport fee receipt issued by Kongu Engineering College CampusBus System.',
        leftX,
        footerY
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#111111')
      .text('Authorized Transport Officer, KEC', leftX + pageWidth - 200, footerY, {
        width: 200,
        align: 'right',
      });

    doc.end();
  });
}
