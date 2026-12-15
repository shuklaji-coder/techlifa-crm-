import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { EmptyState, TableSkeleton } from '../components/ui/CommonUi';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadFile } from '../lib/api';
import type { AuthUser } from '../types/crm';

const REPORT_TYPES = [
  { key: 'daily_leads', label: 'Daily Lead Report' },
  { key: 'weekly_leads', label: 'Weekly Lead Report' },
  { key: 'monthly_leads', label: 'Monthly Lead Report' },
  { key: 'employee_performance', label: 'Employee Performance Report' },
  { key: 'source_wise', label: 'Source-wise Lead Report' },
  { key: 'conversion', label: 'Conversion Report' },
  { key: 'lost_leads', label: 'Lost Lead Report' },
  { key: 'follow_ups', label: 'Follow-up Report' },
  { key: 'revenue', label: 'Revenue Report' },
];

export function ReportsPage() {
  const { showToast } = useToast();
  const [reportType, setReportType] = useState('daily_leads');
  const [datePreset, setDatePreset] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [employeeId, setEmployeeId] = useState('');

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
  });

  const params = new URLSearchParams({ datePreset });
  if (datePreset === 'custom') {
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
  }
  if (employeeId) params.set('employeeId', employeeId);

  const { data, isLoading } = useQuery({
    queryKey: ['report', reportType, datePreset, fromDate, toDate, employeeId],
    queryFn: () =>
      apiFetch<{
        title: string;
        columns: string[];
        rows: Array<Record<string, unknown>>;
      }>(`/api/reports/${reportType}?${params.toString()}`),
  });

  const handleExport = async (format: 'csv' | 'xlsx') => {
    const exp = new URLSearchParams(params);
    exp.set('format', format);
    await downloadFile(`/api/reports/${reportType}?${exp.toString()}`, `techlifa-${reportType}.${format}`);
    showToast(`Downloaded ${reportType} (${format.toUpperCase()})`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Admin Reports & Exports</h1>
          <p className="text-sm text-[#718078]">
            Generate real-time database reports with IST date and employee filters.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => handleExport('csv')} className="btn-secondary py-1.5 text-xs">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button onClick={() => handleExport('xlsx')} className="btn-primary py-1.5 text-xs">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-xl border border-[#E3E8E5] bg-white p-1.5">
        {REPORT_TYPES.map((r) => (
          <button
            key={r.key}
            onClick={() => setReportType(r.key)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              reportType === r.key
                ? 'bg-[#0B3D2E] text-white'
                : 'text-[#718078] hover:bg-[#F7F8F7] hover:text-[#17231D]'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="card-surface flex flex-wrap items-center gap-3 p-4">
        <select
          value={datePreset}
          onChange={(e) => setDatePreset(e.target.value)}
          className="input-field w-auto"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="last_7_days">Last 7 Days</option>
          <option value="last_30_days">Last 30 Days</option>
          <option value="this_month">This Month</option>
          <option value="custom">Custom Range</option>
        </select>

        {datePreset === 'custom' && (
          <>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="input-field w-auto"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="input-field w-auto"
            />
          </>
        )}

        <select
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All Employees</option>
          {(usersData?.users ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : !data || data.rows.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No matching rows for this report"
          description="Try widening the date range or removing the employee filter."
        />
      ) : (
        <div className="card-surface overflow-x-auto">
          <div className="border-b border-[#E3E8E5] px-4 py-3">
            <h2 className="text-sm font-bold text-[#17231D]">
              {data.title} ({data.rows.length} rows)
            </h2>
          </div>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                {data.columns.map((col) => (
                  <th key={col} className="px-4 py-3">
                    {col.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8E5]">
              {data.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#F7F8F7]">
                  {data.columns.map((col) => (
                    <td key={col} className="px-4 py-2.5 text-[#17231D]">
                      {String(row[col] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
