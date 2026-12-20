import React, { useState } from 'react';
import {
  Receipt,
  Eye,
  Download,
  Printer,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { BusLogoIcon } from './BrandIllustrations';
import { api, extractErrorMessage } from '../services/api';
import { BusFeeReceiptItem } from '../types';

interface BusFeeReceiptPanelProps {
  receipts: BusFeeReceiptItem[];
}

function formatInr(amount: number) {
  return `₹${(Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatIstDisplayDate(dateStr?: string | null) {
  if (!dateStr) return 'Pending';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getFeeStatusBadgeClass(status: BusFeeReceiptItem['paymentStatus']) {
  if (status === 'Paid') return 'bg-[#22C55E] text-white border-[#111111]';
  if (status === 'Partially Paid') return 'bg-[#F97316] text-white border-[#111111]';
  return 'bg-[#EF4444] text-white border-[#111111]';
}

export function getFeeStatusIcon(status: BusFeeReceiptItem['paymentStatus']) {
  if (status === 'Paid') return <CheckCircle2 className="w-3.5 h-3.5" />;
  if (status === 'Partially Paid') return <Clock className="w-3.5 h-3.5" />;
  return <AlertCircle className="w-3.5 h-3.5" />;
}

export const BusFeeReceiptPanel: React.FC<BusFeeReceiptPanelProps> = ({ receipts }) => {
  const [selectedReceipt, setSelectedReceipt] = useState<BusFeeReceiptItem | null>(
    receipts[0] || null
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleDownloadPdf = async (receipt: BusFeeReceiptItem) => {
    setError('');
    setDownloadingId(receipt._id);
    try {
      const res = await api.get(`/bus-fees/my-receipts/${receipt._id}/pdf`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `KEC-BusFee-${receipt.receiptNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to download PDF receipt.'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenUploaded = async (receipt: BusFeeReceiptItem) => {
    setError('');
    try {
      const res = await api.get(`/bus-fees/my-receipts/${receipt._id}/uploaded`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to open uploaded official receipt.'));
    }
  };

  const handlePrintReceipt = (receipt: BusFeeReceiptItem) => {
    const win = window.open('', '_blank', 'width=860,height=920');
    if (!win) {
      setSelectedReceipt(receipt);
      window.print();
      return;
    }

    const paymentsRows = (receipt.payments || [])
      .filter((p) => p.verified !== false)
      .map(
        (p) => `
        <tr>
          <td>${escapeHtml(formatIstDisplayDate(p.paymentDate))}</td>
          <td>${escapeHtml(p.paymentMethod)}</td>
          <td>${escapeHtml(p.transactionId || p.receiptReference || '—')}</td>
          <td style="text-align:right;font-weight:700;">${escapeHtml(formatInr(p.amount))}</td>
        </tr>`
      )
      .join('');

    const statusBg =
      receipt.paymentStatus === 'Paid'
        ? '#22C55E'
        : receipt.paymentStatus === 'Partially Paid'
          ? '#F97316'
          : '#EF4444';

    win.document.write(`<!DOCTYPE html>
      <html>
      <head>
        <title>KEC Bus Fee Receipt - ${escapeHtml(receipt.receiptNumber)}</title>
        <style>
          body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 28px; }
          .sheet { max-width: 760px; margin: 0 auto; border: 2px solid #111; padding: 24px; }
          .header { display: flex; align-items: center; justify-content: space-between; background: #FFDF00; border: 2px solid #111; padding: 16px; margin-bottom: 18px; }
          .logo { width: 52px; height: 52px; border-radius: 50%; background: #111; color: #FFDF00; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 16px; }
          .status { background: ${statusBg}; color: #fff; padding: 6px 14px; font-weight: 800; border: 2px solid #111; font-size: 12px; text-transform: uppercase; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px; margin-bottom: 18px; }
          .label { font-size: 11px; text-transform: uppercase; color: #555; font-weight: 700; }
          .val { font-size: 14px; font-weight: 700; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 18px; }
          th, td { border: 1px solid #111; padding: 8px 10px; font-size: 13px; text-align: left; }
          th { background: #FAFBF1; font-weight: 800; }
          .footer { display: flex; justify-content: space-between; border-top: 1px solid #111; padding-top: 12px; font-size: 12px; margin-top: 24px; }
          @media print { body { margin: 0; } .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="header">
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="logo">KEC</div>
              <div>
                <div style="font-size:18px;font-weight:800;">${escapeHtml(receipt.collegeName)}</div>
                <div style="font-size:12px;font-weight:700;">Official Student Bus Fee Receipt</div>
              </div>
            </div>
            <div class="status">${escapeHtml(receipt.paymentStatus)}</div>
          </div>

          <div class="grid">
            <div><div class="label">Receipt Number</div><div class="val">${escapeHtml(receipt.receiptNumber)}</div></div>
            <div><div class="label">Academic Year</div><div class="val">${escapeHtml(receipt.academicYear)}</div></div>
            <div><div class="label">Student Name</div><div class="val">${escapeHtml(receipt.studentName)}</div></div>
            <div><div class="label">Roll Number</div><div class="val">${escapeHtml(receipt.rollNumber)}</div></div>
            <div><div class="label">Department</div><div class="val">${escapeHtml(receipt.department)}</div></div>
            <div><div class="label">Year of Study</div><div class="val">Year ${escapeHtml(receipt.yearOfStudy)}</div></div>
            <div><div class="label">Bus Number</div><div class="val">${escapeHtml(receipt.busNumber)}</div></div>
            <div><div class="label">Route Name</div><div class="val">${escapeHtml(receipt.routeName)}</div></div>
            <div><div class="label">Boarding Point</div><div class="val">${escapeHtml(receipt.boardingPoint || '—')}</div></div>
            <div><div class="label">Payment Date</div><div class="val">${escapeHtml(formatIstDisplayDate(receipt.paymentDate))}</div></div>
            <div><div class="label">Payment Method</div><div class="val">${escapeHtml(receipt.paymentMethod || '—')}</div></div>
            <div><div class="label">Transaction ID</div><div class="val">${escapeHtml(receipt.transactionId || '—')}</div></div>
          </div>

          <table>
            <thead><tr><th>Fee Breakdown</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>
              <tr><td>Total Bus Fee</td><td style="text-align:right;font-weight:700;">${escapeHtml(formatInr(receipt.totalBusFee))}</td></tr>
              <tr><td>Verified Amount Paid</td><td style="text-align:right;font-weight:700;">${escapeHtml(formatInr(receipt.amountPaid))}</td></tr>
              <tr style="background:#FFDF00;"><td><strong>Remaining Balance</strong></td><td style="text-align:right;font-weight:800;">${escapeHtml(formatInr(receipt.remainingBalance))}</td></tr>
            </tbody>
          </table>

          <div style="font-size:12px;font-weight:800;text-transform:uppercase;">Payment History</div>
          <table>
            <thead><tr><th>Date</th><th>Method</th><th>Transaction ID</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>${paymentsRows || '<tr><td colspan="4">No verified payments recorded yet.</td></tr>'}</tbody>
          </table>

          <div class="footer">
            <span>Generated via KEC CampusBus Transport Portal</span>
            <strong>Authorized Transport Officer, KEC</strong>
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>`);
    win.document.close();
  };

  const activeReceipt =
    (selectedReceipt && receipts.find((r) => r._id === selectedReceipt._id)) || receipts[0] || null;

  return (
    <div className="space-y-6">
      <div className="nb-card bg-[#FFDF00] text-[#111111] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-2">
            <Receipt className="w-6 h-6" />
            Bus Fee Receipt
          </h1>
          <p className="text-xs font-bold mt-1">
            View, download PDF, or print your official Kongu Engineering College bus fee receipts.
          </p>
        </div>
        <span className="nb-badge bg-white text-[#111111] text-xs px-3 py-1">
          {receipts.length} {receipts.length === 1 ? 'Receipt' : 'Receipts'}
        </span>
      </div>

      {error && (
        <div className="nb-card bg-[#FFA1AD] text-[#111111] p-3.5 text-xs font-extrabold">
          {error}
        </div>
      )}

      {receipts.length === 0 ? (
        <div className="nb-card-surface p-8 text-center space-y-2">
          <div className="font-display font-extrabold text-xl">No Bus Fee Receipts Found</div>
          <p className="text-sm font-semibold opacity-75">
            Your bus fee records will appear here once recorded by the KEC Transport Administrator.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Receipt List */}
          <div className="space-y-3">
            {receipts.map((r) => {
              const isSelected = activeReceipt?._id === r._id;
              return (
                <div
                  key={r._id}
                  className={`p-4 rounded-[12px] border-[3px] border-[#111111] transition-all space-y-3 ${
                    isSelected
                      ? 'bg-[#FFDF00] text-[#111111] shadow-[5px_6px_0_#111111]'
                      : 'bg-white dark:bg-[#1F1F1F] shadow-[3px_4px_0_#111111]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-extrabold text-sm">{r.receiptNumber}</div>
                      <div className="text-xs font-bold opacity-80">
                        Academic Year: {r.academicYear}
                      </div>
                    </div>
                    <span
                      className={`nb-badge text-[10px] px-2 py-0.5 ${getFeeStatusBadgeClass(
                        r.paymentStatus
                      )}`}
                    >
                      {getFeeStatusIcon(r.paymentStatus)}
                      {r.paymentStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <div>Total: {formatInr(r.totalBusFee)}</div>
                    <div>Paid: {formatInr(r.amountPaid)}</div>
                    <div className="col-span-2">Balance: {formatInr(r.remainingBalance)}</div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedReceipt(r)}
                      className="nb-btn-white px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View Receipt
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === r._id}
                      onClick={() => handleDownloadPdf(r)}
                      className="nb-btn px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingId === r._id ? 'Preparing...' : 'Download PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintReceipt(r)}
                      className="nb-btn-white px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Receipt
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detailed Official College Receipt View */}
          {activeReceipt && (
            <div className="lg:col-span-2 nb-card-surface p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFDF00] text-[#111111] border-[2.5px] border-[#111111] rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#111111] flex items-center justify-center shrink-0">
                    <BusLogoIcon className="w-8 h-8" />
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-base sm:text-lg">
                      {activeReceipt.collegeName}
                    </div>
                    <div className="text-xs font-extrabold uppercase tracking-wide">
                      Official Student Bus Fee Receipt
                    </div>
                  </div>
                </div>
                <span
                  className={`nb-badge text-xs px-3 py-1 ${getFeeStatusBadgeClass(
                    activeReceipt.paymentStatus
                  )}`}
                >
                  {getFeeStatusIcon(activeReceipt.paymentStatus)}
                  {activeReceipt.paymentStatus}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(activeReceipt)}
                  disabled={downloadingId === activeReceipt._id}
                  className="nb-btn px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(activeReceipt)}
                  className="nb-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  Print Receipt
                </button>
                {activeReceipt.uploadedReceipt && (
                  <button
                    type="button"
                    onClick={() => handleOpenUploaded(activeReceipt)}
                    className="nb-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    Official Attachment
                  </button>
                )}
                {selectedReceipt && (
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt(null)}
                    className="lg:hidden nb-btn-white p-2 text-xs"
                    aria-label="Close receipt preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                {[
                  ['Receipt Number', activeReceipt.receiptNumber],
                  ['Academic Year', activeReceipt.academicYear],
                  ['Student Name', activeReceipt.studentName],
                  ['Roll Number', activeReceipt.rollNumber],
                  ['Department', activeReceipt.department],
                  ['Year of Study', `Year ${activeReceipt.yearOfStudy}`],
                  ['Bus Number', activeReceipt.busNumber || 'Unassigned'],
                  ['Route Name', activeReceipt.routeName || 'Unassigned'],
                  ['Boarding Point', activeReceipt.boardingPoint || '—'],
                  ['Payment Date', formatIstDisplayDate(activeReceipt.paymentDate)],
                  ['Payment Method', activeReceipt.paymentMethod || '—'],
                  ['Transaction ID', activeReceipt.transactionId || '—'],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="p-3 rounded-lg border-2 border-[#111111]/20 dark:border-[#FAFBF1]/20"
                  >
                    <div className="text-[11px] font-extrabold uppercase opacity-70">{label}</div>
                    <div className="font-extrabold mt-0.5 break-words">{val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl border-[2.5px] border-[#111111] bg-[#A2DCF3] text-[#111111]">
                  <div className="text-xs font-extrabold uppercase">Total Bus Fee</div>
                  <div className="font-display font-extrabold text-2xl mt-1">
                    {formatInr(activeReceipt.totalBusFee)}
                  </div>
                </div>
                <div className="p-4 rounded-xl border-[2.5px] border-[#111111] bg-[#B9EFA5] text-[#111111]">
                  <div className="text-xs font-extrabold uppercase">Amount Paid</div>
                  <div className="font-display font-extrabold text-2xl mt-1">
                    {formatInr(activeReceipt.amountPaid)}
                  </div>
                </div>
                <div className="p-4 rounded-xl border-[2.5px] border-[#111111] bg-[#FFDF00] text-[#111111]">
                  <div className="text-xs font-extrabold uppercase">Remaining Balance</div>
                  <div className="font-display font-extrabold text-2xl mt-1">
                    {formatInr(activeReceipt.remainingBalance)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-display font-extrabold text-base">
                  Verified Payment History ({activeReceipt.payments?.length || 0})
                </h3>
                {!activeReceipt.payments?.length ? (
                  <p className="text-xs font-semibold opacity-75">
                    No verified payments recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                          <th className="py-2 pr-3 font-extrabold">Date</th>
                          <th className="py-2 pr-3 font-extrabold">Method</th>
                          <th className="py-2 pr-3 font-extrabold">Transaction ID</th>
                          <th className="py-2 pr-3 font-extrabold">Remarks</th>
                          <th className="py-2 font-extrabold text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeReceipt.payments.map((p, idx) => (
                          <tr
                            key={p._id || idx}
                            className="border-b border-[#111111]/15 dark:border-[#FAFBF1]/15"
                          >
                            <td className="py-2 pr-3 font-bold">
                              {formatIstDisplayDate(p.paymentDate)}
                            </td>
                            <td className="py-2 pr-3 font-bold">{p.paymentMethod}</td>
                            <td className="py-2 pr-3 font-mono">{p.transactionId || '—'}</td>
                            <td className="py-2 pr-3">{p.remarks || '—'}</td>
                            <td className="py-2 font-extrabold text-right">
                              {formatInr(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
