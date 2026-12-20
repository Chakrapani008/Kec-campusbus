import React, { useEffect, useState, useCallback } from 'react';
import {
  Receipt,
  Search,
  Plus,
  Upload,
  FileCheck2,
  Download,
  Edit3,
  History,
  DollarSign,
  X,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { BusFeeReceiptItem, UserSummary } from '../../types';
import {
  getFeeStatusBadgeClass,
  getFeeStatusIcon,
} from '../../components/BusFeeReceiptPanel';

interface AdminBusFeesPanelProps {
  students: UserSummary[];
  setNotice: (msg: string, isErr?: boolean) => void;
}

interface FeeSummary {
  totalRecords: number;
  paidCount: number;
  partiallyPaidCount: number;
  pendingCount: number;
  totalFeeAmount: number;
  totalPaidAmount: number;
  totalRemainingBalance: number;
}

function formatInr(amount: number) {
  return `₹${(Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const AdminBusFeesPanel: React.FC<AdminBusFeesPanelProps> = ({
  students,
  setNotice,
}) => {
  const [receipts, setReceipts] = useState<BusFeeReceiptItem[]>([]);
  const [summary, setSummary] = useState<FeeSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [academicYearFilter, setAcademicYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createForm, setCreateForm] = useState({
    studentId: '',
    academicYear: '2026-2027',
    boardingPoint: '',
    totalBusFee: '18000',
    receiptNumber: '',
    notes: '',
    includeInitialPayment: false,
    paymentAmount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI',
    transactionId: '',
    remarks: '',
  });

  const [paymentModalReceipt, setPaymentModalReceipt] = useState<BusFeeReceiptItem | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI',
    transactionId: '',
    remarks: '',
  });

  const [editModalReceipt, setEditModalReceipt] = useState<BusFeeReceiptItem | null>(null);
  const [editForm, setEditForm] = useState({
    academicYear: '',
    boardingPoint: '',
    totalBusFee: '',
    notes: '',
  });

  const [historyModalReceipt, setHistoryModalReceipt] = useState<BusFeeReceiptItem | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const loadReceipts = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (academicYearFilter !== 'all') params.set('academicYear', academicYearFilter);
      if (statusFilter !== 'all') params.set('paymentStatus', statusFilter);

      const res = await api.get(`/bus-fees?${params.toString()}`);
      setReceipts(res.data.receipts || []);
      setSummary(res.data.summary || null);
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Failed to load bus fee records.'), true);
    } finally {
      setLoading(false);
    }
  }, [search, academicYearFilter, statusFilter, setNotice]);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Record<string, unknown> = {
        studentId: createForm.studentId,
        academicYear: createForm.academicYear,
        boardingPoint: createForm.boardingPoint,
        totalBusFee: Number(createForm.totalBusFee),
        notes: createForm.notes,
        ...(createForm.receiptNumber.trim()
          ? { receiptNumber: createForm.receiptNumber.trim() }
          : {}),
      };

      if (createForm.includeInitialPayment && Number(createForm.paymentAmount) > 0) {
        payload.initialPayment = {
          amount: Number(createForm.paymentAmount),
          paymentDate: createForm.paymentDate,
          paymentMethod: createForm.paymentMethod,
          transactionId: createForm.transactionId,
          remarks: createForm.remarks,
          verified: true,
        };
      }

      await api.post('/bus-fees', payload);
      setNotice('Bus fee record created successfully.');
      setCreateForm((prev) => ({
        ...prev,
        studentId: '',
        boardingPoint: '',
        receiptNumber: '',
        notes: '',
        includeInitialPayment: false,
        paymentAmount: '',
        transactionId: '',
        remarks: '',
      }));
      loadReceipts();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalReceipt) return;
    try {
      await api.post(`/bus-fees/${paymentModalReceipt._id}/payments`, {
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        transactionId: paymentForm.transactionId,
        remarks: paymentForm.remarks,
        verified: true,
      });
      setNotice('Payment instalment recorded and balance updated.');
      setPaymentModalReceipt(null);
      setPaymentForm({
        amount: '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'UPI',
        transactionId: '',
        remarks: '',
      });
      loadReceipts();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleUpdateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalReceipt) return;
    try {
      await api.put(`/bus-fees/${editModalReceipt._id}`, {
        academicYear: editForm.academicYear,
        boardingPoint: editForm.boardingPoint,
        totalBusFee: Number(editForm.totalBusFee),
        notes: editForm.notes,
      });
      setNotice('Bus fee record updated.');
      setEditModalReceipt(null);
      loadReceipts();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleUploadFile = async (receiptId: string, file: File | null) => {
    if (!file) return;
    setUploadingId(receiptId);
    try {
      const formData = new FormData();
      formData.append('receiptFile', file);
      await api.post(`/bus-fees/${receiptId}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNotice('Official fee receipt uploaded securely.');
      loadReceipts();
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Receipt upload failed.'), true);
    } finally {
      setUploadingId(null);
    }
  };

  const handleGenerateReceipt = async (receiptId: string) => {
    try {
      await api.post(`/bus-fees/${receiptId}/generate`);
      setNotice('Official bus fee receipt generated from verified payment records.');
      loadReceipts();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleDownloadPdf = async (receipt: BusFeeReceiptItem) => {
    try {
      const res = await api.get(`/bus-fees/${receipt._id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `KEC-BusFee-${receipt.receiptNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Failed to download PDF.'), true);
    }
  };

  const academicYears = Array.from(
    new Set(['2025-2026', '2026-2027', ...receipts.map((r) => r.academicYear)])
  );

  return (
    <div className="space-y-6">
      <div className="nb-card bg-[#FFDF00] text-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-extrabold text-2xl flex items-center gap-2">
            <Receipt className="w-6 h-6" />
            Bus Fee Management
          </h2>
          <p className="text-xs font-bold mt-1">
            Record verified student bus fee payments, track balances, upload official receipts, and
            generate PDFs.
          </p>
        </div>
        {summary && (
          <div className="flex flex-wrap gap-2 text-xs font-extrabold">
            <span className="nb-badge bg-[#B9EFA5] px-2.5 py-1">
              Paid: {summary.paidCount}
            </span>
            <span className="nb-badge bg-[#FFBE76] px-2.5 py-1">
              Partial: {summary.partiallyPaidCount}
            </span>
            <span className="nb-badge bg-[#FFA1AD] px-2.5 py-1">
              Pending: {summary.pendingCount}
            </span>
            <span className="nb-badge bg-white px-2.5 py-1">
              Collected: {formatInr(summary.totalPaidAmount)}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add Bus Fee Record */}
        <div className="nb-card-surface p-5">
          <h3 className="font-display font-extrabold text-lg mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5" />
            Add Bus Fee Record
          </h3>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">Student</label>
              <select
                required
                value={createForm.studentId}
                onChange={(e) => setCreateForm({ ...createForm, studentId: e.target.value })}
                className="nb-input text-sm"
              >
                <option value="">-- Select Student --</option>
                {students
                  .filter((s) => s.approvalStatus === 'approved')
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.rollNumber} — {s.name} ({s.department})
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-extrabold uppercase mb-1">
                  Academic Year
                </label>
                <input
                  type="text"
                  required
                  value={createForm.academicYear}
                  onChange={(e) => setCreateForm({ ...createForm, academicYear: e.target.value })}
                  className="nb-input text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase mb-1">
                  Total Bus Fee (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={createForm.totalBusFee}
                  onChange={(e) => setCreateForm({ ...createForm, totalBusFee: e.target.value })}
                  className="nb-input text-sm"
                />
              </div>
            </div>
            <input
              type="text"
              placeholder="Boarding Point (e.g. Perundurai Bus Stand)"
              value={createForm.boardingPoint}
              onChange={(e) => setCreateForm({ ...createForm, boardingPoint: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              placeholder="Custom Receipt # (optional)"
              value={createForm.receiptNumber}
              onChange={(e) => setCreateForm({ ...createForm, receiptNumber: e.target.value })}
              className="nb-input text-sm"
            />

            <label className="flex items-center gap-2 text-xs font-extrabold cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={createForm.includeInitialPayment}
                onChange={(e) =>
                  setCreateForm({ ...createForm, includeInitialPayment: e.target.checked })
                }
              />
              Record verified initial payment now
            </label>

            {createForm.includeInitialPayment && (
              <div className="p-3 rounded-lg border-2 border-[#111111] space-y-2 bg-[#FAFBF1] dark:bg-[#262626]">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="Amount Paid (₹)"
                    value={createForm.paymentAmount}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, paymentAmount: e.target.value })
                    }
                    className="nb-input text-xs"
                  />
                  <input
                    type="date"
                    required
                    value={createForm.paymentDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, paymentDate: e.target.value })
                    }
                    className="nb-input text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={createForm.paymentMethod}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, paymentMethod: e.target.value })
                    }
                    className="nb-input text-xs"
                  >
                    {['UPI', 'Bank Transfer', 'Cash', 'DD', 'Card', 'Challan', 'Other'].map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    placeholder="Transaction ID"
                    value={createForm.transactionId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, transactionId: e.target.value })
                    }
                    className="nb-input text-xs"
                  />
                </div>
              </div>
            )}

            <button type="submit" className="nb-btn w-full py-2.5 text-sm">
              Save Bus Fee Record
            </button>
          </form>
        </div>

        {/* Fee Records Table + Search/Filters */}
        <div className="lg:col-span-2 nb-card-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                type="text"
                placeholder="Search student name, roll number, receipt #..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="nb-input pl-9 text-sm"
              />
            </div>
            <select
              value={academicYearFilter}
              onChange={(e) => setAcademicYearFilter(e.target.value)}
              className="nb-input sm:w-40 text-sm"
            >
              <option value="all">All Years</option>
              {academicYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="nb-input sm:w-44 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </div>

          {loading ? (
            <p className="text-sm font-bold">Loading fee records...</p>
          ) : receipts.length === 0 ? (
            <p className="text-sm font-semibold opacity-75">
              No bus fee records match the selected filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                    <th className="py-2 pr-3 font-extrabold">Student</th>
                    <th className="py-2 pr-3 font-extrabold">Receipt / Year</th>
                    <th className="py-2 pr-3 font-extrabold">Fee / Paid / Bal</th>
                    <th className="py-2 pr-3 font-extrabold">Status</th>
                    <th className="py-2 font-extrabold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((r) => (
                    <tr
                      key={r._id}
                      className="border-b border-[#111111]/15 dark:border-[#FAFBF1]/15"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-extrabold">{r.studentName}</div>
                        <div className="opacity-75 font-bold">
                          {r.rollNumber} • {r.busNumber}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-extrabold">{r.receiptNumber}</div>
                        <div className="opacity-75">{r.academicYear}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-bold">
                        <div>Total: {formatInr(r.totalBusFee)}</div>
                        <div>Paid: {formatInr(r.amountPaid)}</div>
                        <div>Bal: {formatInr(r.remainingBalance)}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`nb-badge text-[10px] px-2 py-0.5 ${getFeeStatusBadgeClass(
                            r.paymentStatus
                          )}`}
                        >
                          {getFeeStatusIcon(r.paymentStatus)}
                          {r.paymentStatus}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalReceipt(r);
                              setPaymentForm({
                                amount: String(r.remainingBalance || ''),
                                paymentDate: new Date().toISOString().slice(0, 10),
                                paymentMethod: 'UPI',
                                transactionId: '',
                                remarks: '',
                              });
                            }}
                            disabled={r.remainingBalance <= 0}
                            className="nb-btn px-2 py-1 text-[11px] inline-flex items-center gap-1"
                            title="Add Payment Instalment"
                          >
                            <DollarSign className="w-3 h-3" />
                            Pay
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditModalReceipt(r);
                              setEditForm({
                                academicYear: r.academicYear,
                                boardingPoint: r.boardingPoint || '',
                                totalBusFee: String(r.totalBusFee),
                                notes: r.notes || '',
                              });
                            }}
                            className="nb-btn-white p-1.5"
                            title="Edit Fee Info"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <label
                            className="nb-btn-white p-1.5 cursor-pointer inline-flex items-center"
                            title="Upload Official Receipt"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              className="hidden"
                              disabled={uploadingId === r._id}
                              onChange={(e) =>
                                handleUploadFile(r._id, e.target.files?.[0] || null)
                              }
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleGenerateReceipt(r._id)}
                            className="nb-btn-white p-1.5"
                            title="Generate Official Receipt"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(r)}
                            className="nb-btn-white p-1.5"
                            title="Download PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryModalReceipt(r)}
                            className="nb-btn-white p-1.5"
                            title="View Payment History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add Payment Modal */}
      {paymentModalReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Record Payment — {paymentModalReceipt.rollNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalReceipt(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-bold">
              Remaining Balance: {formatInr(paymentModalReceipt.remainingBalance)}
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <input
                type="number"
                min={1}
                max={paymentModalReceipt.remainingBalance}
                step="0.01"
                required
                placeholder="Payment Amount (₹)"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                className="nb-input text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={paymentForm.paymentDate}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentDate: e.target.value })
                  }
                  className="nb-input text-sm"
                />
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })
                  }
                  className="nb-input text-sm"
                >
                  {['UPI', 'Bank Transfer', 'Cash', 'DD', 'Card', 'Challan', 'Other'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Transaction ID / Reference"
                value={paymentForm.transactionId}
                onChange={(e) =>
                  setPaymentForm({ ...paymentForm, transactionId: e.target.value })
                }
                className="nb-input text-sm"
              />
              <input
                type="text"
                placeholder="Remarks (optional)"
                value={paymentForm.remarks}
                onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })}
                className="nb-input text-sm"
              />
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalReceipt(null)}
                  className="nb-btn-white flex-1 py-2 text-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="nb-btn flex-1 py-2 text-sm">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Fee Record Modal */}
      {editModalReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Update Fee Record — {editModalReceipt.receiptNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalReceipt(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateReceipt} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Academic Year"
                value={editForm.academicYear}
                onChange={(e) => setEditForm({ ...editForm, academicYear: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="number"
                required
                min={editModalReceipt.amountPaid}
                placeholder="Total Bus Fee"
                value={editForm.totalBusFee}
                onChange={(e) => setEditForm({ ...editForm, totalBusFee: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="text"
                placeholder="Boarding Point"
                value={editForm.boardingPoint}
                onChange={(e) => setEditForm({ ...editForm, boardingPoint: e.target.value })}
                className="nb-input text-sm"
              />
              <textarea
                rows={2}
                placeholder="Notes"
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="nb-input text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditModalReceipt(null)}
                  className="nb-btn-white flex-1 py-2 text-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="nb-btn flex-1 py-2 text-sm">
                  Update Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment History Modal */}
      {historyModalReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Payment History — {historyModalReceipt.receiptNumber}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModalReceipt(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-bold">
              {historyModalReceipt.studentName} ({historyModalReceipt.rollNumber}) • Paid{' '}
              {formatInr(historyModalReceipt.amountPaid)} of{' '}
              {formatInr(historyModalReceipt.totalBusFee)}
            </div>
            {historyModalReceipt.uploadedReceipt && (
              <div className="p-2.5 rounded-lg border-2 border-[#111111] bg-[#A2DCF3]/40 text-xs font-bold flex items-center justify-between">
                <span>Uploaded: {historyModalReceipt.uploadedReceipt.originalName}</span>
              </div>
            )}
            {!historyModalReceipt.payments?.length ? (
              <p className="text-xs opacity-75">No payment instalments recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {historyModalReceipt.payments.map((p, idx) => (
                  <div
                    key={p._id || idx}
                    className="p-3 rounded-lg border-2 border-[#111111] flex justify-between items-center text-xs font-bold"
                  >
                    <div>
                      <div>
                        {new Date(p.paymentDate).toLocaleDateString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}{' '}
                        • {p.paymentMethod}
                      </div>
                      <div className="opacity-70">
                        Txn: {p.transactionId || '—'} {p.remarks ? `• ${p.remarks}` : ''}
                      </div>
                    </div>
                    <div className="font-extrabold text-sm">{formatInr(p.amount)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
