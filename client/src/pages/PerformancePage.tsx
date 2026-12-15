import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, PhoneCall, Target, TrendingUp } from 'lucide-react';
import { TableSkeleton } from '../components/ui/CommonUi';
import { apiFetch } from '../lib/api';
import { formatInr } from '../lib/format';
import type { EmployeePerformanceItem } from '../types/crm';

export function PerformancePage() {
  const [datePreset, setDatePreset] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const params = new URLSearchParams({ datePreset });
  if (datePreset === 'custom') {
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
  }

  const { data, isLoading } = useQuery({
    queryKey: ['performance', datePreset, fromDate, toDate],
    queryFn: () =>
      apiFetch<{ employees: EmployeePerformanceItem[] }>(
        `/api/analytics/performance?${params.toString()}`
      ),
  });

  const employees = data?.employees ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Team Performance</h1>
          <p className="text-sm text-[#718078]">
            Separates Lead Generation (<span className="font-semibold">Created By</span>), Ownership (
            <span className="font-semibold">Assigned To</span>), and Deal Closure (
            <span className="font-semibold">Closed By</span>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {employees.map((emp) => (
              <div key={emp.user.id} className="card-surface p-5">
                <div className="flex items-start justify-between border-b border-[#E3E8E5] pb-3.5">
                  <div>
                    <h2 className="text-lg font-bold text-[#17231D]">{emp.user.name}</h2>
                    <p className="text-xs text-[#718078]">{emp.user.designation}</p>
                  </div>
                  <span className="rounded-lg bg-[#0B3D2E]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#0B3D2E]">
                    {emp.dealsClosedBy.conversionRate}% Conv.
                  </span>
                </div>

                {/* A, B, C Pillars */}
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] p-3">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#718078]">
                      <TrendingUp className="h-3 w-3 text-[#145C43]" />
                      A. Generated
                    </div>
                    <p className="mt-1 font-mono text-lg font-bold text-[#17231D]">
                      {emp.leadsGeneratedBy.totalLeadsAdded}
                    </p>
                    <p className="text-[11px] text-[#718078]">Leads added</p>
                  </div>

                  <div className="rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] p-3">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#718078]">
                      <Target className="h-3 w-3 text-[#C9A86A]" />
                      B. Assigned
                    </div>
                    <p className="mt-1 font-mono text-lg font-bold text-[#17231D]">
                      {emp.leadsAssignedTo.leadsAssigned}
                    </p>
                    <p className="text-[11px] text-[#718078]">
                      {emp.leadsAssignedTo.leadsContacted} contacted
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#145C43]/30 bg-[#0B3D2E]/[0.04] p-3">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#0B3D2E]">
                      <Award className="h-3 w-3 text-[#145C43]" />
                      C. Closed Won
                    </div>
                    <p className="mt-1 font-mono text-lg font-bold text-[#145C43]">
                      {formatInr(emp.dealsClosedBy.totalWonDealValue)}
                    </p>
                    <p className="text-[11px] text-[#718078]">
                      {emp.dealsClosedBy.dealsWon} won / {emp.dealsClosedBy.dealsLost} lost
                    </p>
                  </div>
                </div>

                {/* Activity Breakdown */}
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#E3E8E5] pt-3.5 text-xs sm:grid-cols-6">
                  <MiniStat label="Calls" value={emp.activities.callsMade} />
                  <MiniStat label="WhatsApp" value={emp.activities.whatsappLogged} />
                  <MiniStat label="Emails" value={emp.activities.emailsSent} />
                  <MiniStat label="Meetings" value={emp.activities.meetingsBooked} />
                  <MiniStat label="Proposals" value={emp.activities.proposalsSent} />
                  <MiniStat
                    label="Pending F/U"
                    value={emp.leadsAssignedTo.pendingFollowUps}
                    highlight={emp.leadsAssignedTo.pendingFollowUps > 0}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Comparison Table */}
          <div className="card-surface overflow-x-auto">
            <div className="flex items-center gap-2 border-b border-[#E3E8E5] px-4 py-3">
              <PhoneCall className="h-4 w-4 text-[#145C43]" />
              <h3 className="text-sm font-bold text-[#17231D]">Full Comparison Matrix</h3>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Leads Added</th>
                  <th className="px-3 py-2.5">Assigned</th>
                  <th className="px-3 py-2.5">Contacted</th>
                  <th className="px-3 py-2.5">Calls</th>
                  <th className="px-3 py-2.5">WhatsApp</th>
                  <th className="px-3 py-2.5">Emails</th>
                  <th className="px-3 py-2.5">F/U Done</th>
                  <th className="px-3 py-2.5">Meetings</th>
                  <th className="px-3 py-2.5">Proposals</th>
                  <th className="px-3 py-2.5">Won</th>
                  <th className="px-3 py-2.5">Lost</th>
                  <th className="px-3 py-2.5">Won Value</th>
                  <th className="px-3 py-2.5">Pending F/U</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E8E5]">
                {employees.map((e) => (
                  <tr key={e.user.id} className="hover:bg-[#F7F8F7]">
                    <td className="px-3 py-2.5 font-semibold text-[#17231D]">{e.user.name}</td>
                    <td className="px-3 py-2.5 font-mono">{e.leadsGeneratedBy.totalLeadsAdded}</td>
                    <td className="px-3 py-2.5 font-mono">{e.leadsAssignedTo.leadsAssigned}</td>
                    <td className="px-3 py-2.5 font-mono">{e.leadsAssignedTo.leadsContacted}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.callsMade}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.whatsappLogged}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.emailsSent}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.followUpsCompleted}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.meetingsBooked}</td>
                    <td className="px-3 py-2.5 font-mono">{e.activities.proposalsSent}</td>
                    <td className="px-3 py-2.5 font-mono font-bold text-[#145C43]">
                      {e.dealsClosedBy.dealsWon}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-red-600">{e.dealsClosedBy.dealsLost}</td>
                    <td className="px-3 py-2.5 font-mono font-bold">
                      {formatInr(e.dealsClosedBy.totalWonDealValue)}
                    </td>
                    <td className="px-3 py-2.5 font-mono">{e.leadsAssignedTo.pendingFollowUps}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] font-medium text-[#718078]">{label}</p>
      <p className={`font-mono text-sm font-bold ${highlight ? 'text-amber-700' : 'text-[#17231D]'}`}>
        {value}
      </p>
    </div>
  );
}
