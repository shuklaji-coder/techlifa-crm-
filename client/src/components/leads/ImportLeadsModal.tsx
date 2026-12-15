import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch, downloadFile } from '../../lib/api';
import { formatInr } from '../../lib/format';

interface ImportRowPreview {
  rowNumber: number;
  businessName: string;
  phone: string;
  email: string | null;
  leadSource: string;
  serviceRequired: string;
  estimatedBudget: number;
  assignedToName: string;
  status: 'VALID' | 'DUPLICATE' | 'ERROR';
  message: string;
}

interface ImportResponse {
  dryRun: boolean;
  importedCount?: number;
  leadCodes?: string[];
  summary: {
    totalRows: number;
    validCount: number;
    duplicateCount: number;
    errorCount: number;
  };
  rows: ImportRowPreview[];
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export function ImportLeadsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [fileName, setFileName] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const [overrideDuplicates, setOverrideDuplicates] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  const previewMutation = useMutation({
    mutationFn: (payload: { fileName: string; fileBase64: string }) =>
      apiFetch<ImportResponse>('/api/leads/import', {
        method: 'POST',
        body: JSON.stringify({ ...payload, dryRun: true }),
      }),
    onSuccess: (data) => {
      setPreview(data);
    },
    onError: (err) => {
      setPreview(null);
      showToast('Could not parse file', 'error', err instanceof Error ? err.message : undefined);
    },
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiFetch<ImportResponse>('/api/leads/import', {
        method: 'POST',
        body: JSON.stringify({
          fileName,
          fileBase64,
          dryRun: false,
          overrideDuplicates: isAdmin ? overrideDuplicates : false,
          duplicateOverrideReason:
            isAdmin && overrideDuplicates ? overrideReason.trim() : undefined,
        }),
      }),
    onSuccess: (data) => {
      showToast(
        `Imported ${data.importedCount} leads!`,
        'success',
        data.leadCodes && data.leadCodes.length > 0
          ? `Created ${data.leadCodes[0]} to ${data.leadCodes[data.leadCodes.length - 1]}`
          : undefined
      );
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      handleResetAndClose();
    },
    onError: (err) => {
      showToast('Import failed', 'error', err instanceof Error ? err.message : undefined);
    },
  });

  if (!open) return null;

  const handleResetAndClose = () => {
    setFileName('');
    setFileBase64('');
    setPreview(null);
    setOverrideDuplicates(false);
    setOverrideReason('');
    onClose();
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const base64 = await fileToBase64(file);
    setFileName(file.name);
    setFileBase64(base64);
    setOverrideDuplicates(false);
    setOverrideReason('');
    previewMutation.mutate({ fileName: file.name, fileBase64: base64 });
  };

  const importableCount = preview
    ? preview.summary.validCount + (isAdmin && overrideDuplicates ? preview.summary.duplicateCount : 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/55 p-4">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#E3E8E5] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E3E8E5] bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#17231D]">Bulk Import Leads (CSV / Excel)</h2>
            <p className="text-xs text-[#718078]">
              Upload `.xlsx` or `.csv` to auto-assign `TL-00001` IDs and run duplicate checks before saving.
            </p>
          </div>
          <button
            onClick={handleResetAndClose}
            className="rounded-lg p-1.5 text-[#718078] hover:bg-[#F7F8F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Step 1: Template download */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E3E8E5] bg-[#F7F8F7] p-4 sm:flex-row sm:items-center">
            <div className="text-xs">
              <p className="font-bold text-[#17231D]">Step 1: Use Standard Columns (Up to 500 leads/file)</p>
              <p className="mt-0.5 text-[#718078]">
                Required columns: <span className="font-semibold text-[#17231D]">Business Name</span> and{' '}
                <span className="font-semibold text-[#17231D]">Phone Number</span>. Optional: Contact Person, Email, Source, Service, Budget, Notes.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    '/api/leads/import/template?format=csv',
                    'techlifa-leads-import-template.csv'
                  )
                }
                className="btn-secondary py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                CSV Template
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    '/api/leads/import/template?format=xlsx',
                    'techlifa-leads-import-template.xlsx'
                  )
                }
                className="btn-secondary py-1.5 text-xs"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel Template
              </button>
            </div>
          </div>

          {/* Step 2: File Picker */}
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#145C43]/35 bg-[#0B3D2E]/[0.02] px-6 py-8 text-center hover:border-[#145C43]">
            <Upload className="h-8 w-8 text-[#145C43]" />
            <p className="mt-2 text-sm font-semibold text-[#17231D]">
              {fileName ? `Selected: ${fileName}` : 'Click to choose a .xlsx or .csv file'}
            </p>
            <p className="mt-0.5 text-xs text-[#718078]">
              {previewMutation.isPending
                ? 'Validating rows and checking duplicates...'
                : 'Your file will be validated before anything is saved to Firestore.'}
            </p>
            <input
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
          </label>

          {/* Step 3: Validation Preview */}
          {preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E3E8E5] p-3">
                  <p className="text-[11px] font-semibold text-[#718078]">Total Rows</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#17231D]">
                    {preview.summary.totalRows}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-[11px] font-semibold text-[#145C43]">Ready to Import</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#145C43]">
                    {preview.summary.validCount}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-[11px] font-semibold text-amber-800">Duplicates Skipped</p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-800">
                    {preview.summary.duplicateCount}
                  </p>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
                  <p className="text-[11px] font-semibold text-red-700">Invalid Rows</p>
                  <p className="mt-1 font-mono text-lg font-bold text-red-700">
                    {preview.summary.errorCount}
                  </p>
                </div>
              </div>

              {isAdmin && preview.summary.duplicateCount > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-amber-950">
                    <input
                      type="checkbox"
                      checked={overrideDuplicates}
                      onChange={(e) => setOverrideDuplicates(e.target.checked)}
                    />
                    Admin Override: Import {preview.summary.duplicateCount} duplicate row(s) anyway
                  </label>
                  {overrideDuplicates && (
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Mandatory audit reason (min 5 chars)..."
                      className="input-field mt-2 border-amber-300"
                    />
                  )}
                </div>
              )}

              <div className="max-h-64 overflow-auto rounded-xl border border-[#E3E8E5]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                    <tr className="border-b border-[#E3E8E5]">
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Business</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Source / Service</th>
                      <th className="px-3 py-2">Value</th>
                      <th className="px-3 py-2">Owner</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8E5]">
                    {preview.rows.map((r) => (
                      <tr key={r.rowNumber} className="hover:bg-[#F7F8F7]/60">
                        <td className="px-3 py-2 font-mono text-[#718078]">{r.rowNumber}</td>
                        <td className="px-3 py-2 font-semibold text-[#17231D]">{r.businessName}</td>
                        <td className="px-3 py-2 font-mono">{r.phone}</td>
                        <td className="px-3 py-2 text-[#718078]">
                          {r.leadSource} • {r.serviceRequired}
                        </td>
                        <td className="px-3 py-2 font-mono">{formatInr(r.estimatedBudget)}</td>
                        <td className="px-3 py-2">{r.assignedToName}</td>
                        <td className="px-3 py-2">
                          {r.status === 'VALID' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#145C43]">
                              <CheckCircle2 className="h-3 w-3" /> Valid
                            </span>
                          ) : r.status === 'DUPLICATE' ? (
                            <span
                              title={r.message}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                            >
                              <AlertTriangle className="h-3 w-3" /> {r.message}
                            </span>
                          ) : (
                            <span
                              title={r.message}
                              className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700"
                            >
                              <XCircle className="h-3 w-3" /> {r.message}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E3E8E5] pt-4">
            <button type="button" onClick={handleResetAndClose} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={
                importableCount === 0 ||
                commitMutation.isPending ||
                (overrideDuplicates && overrideReason.trim().length < 5)
              }
              onClick={() => commitMutation.mutate()}
              className="btn-primary"
            >
              {commitMutation.isPending
                ? 'Importing Leads...'
                : `Import ${importableCount} Valid Lead${importableCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
