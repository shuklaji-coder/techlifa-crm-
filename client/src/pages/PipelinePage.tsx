import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Kanban, Table2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatInr, formatIstDate } from '../lib/format';
import type { Lead } from '../types/crm';

export function PipelinePage() {
  const { meta } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');

  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [pendingMove, setPendingMove] = useState<{
    lead: Lead;
    targetStageSlug: string;
    targetStageName: string;
  } | null>(null);
  const [lostReason, setLostReason] = useState('');
  const [dealValue, setDealValue] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['leads', 'pipeline'],
    queryFn: () =>
      apiFetch<{ items: Lead[] }>('/api/leads?page=1&pageSize=200&sortBy=updatedAt&sortDir=desc'),
  });

  const stageMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/leads/${pendingMove!.lead.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          stageSlug: pendingMove!.targetStageSlug,
          lostReason: pendingMove!.targetStageSlug === 'lost' ? lostReason : undefined,
          dealValue: dealValue ? Number(dealValue) : undefined,
        }),
      }),
    onSuccess: () => {
      showToast(
        'Stage updated',
        'success',
        `${pendingMove?.lead.lead_code} moved to ${pendingMove?.targetStageName}`
      );
      setPendingMove(null);
      setLostReason('');
      setDealValue('');
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showToast('Could not update stage', 'error', err.message),
  });

  const leads = data?.items ?? [];
  const stages = meta?.stages ?? [];

  if (isLoading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Sales Pipeline</h1>
          <p className="text-sm text-[#718078]">
            Drag and drop deals across stages. Every transition logs an automatic activity record.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#E3E8E5] bg-white p-1">
          <button
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'kanban' ? 'bg-[#0B3D2E] text-white' : 'text-[#718078]'
            }`}
          >
            <Kanban className="h-3.5 w-3.5" />
            Kanban
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'table' ? 'bg-[#0B3D2E] text-white' : 'text-[#718078]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {viewMode === 'kanban' ? (
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4">
          {stages.map((stage) => {
            const stageLeads = leads.filter((l) => l.stage_slug === stage.slug);
            const stageSum = stageLeads.reduce((acc, l) => acc + Number(l.estimated_budget || 0), 0);

            return (
              <div
                key={stage.slug}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!dragLeadId) return;
                  const dragged = leads.find((l) => l.id === dragLeadId);
                  setDragLeadId(null);
                  if (!dragged || dragged.stage_slug === stage.slug) return;
                  setDealValue(String(dragged.estimated_budget ?? 0));
                  setPendingMove({
                    lead: dragged,
                    targetStageSlug: stage.slug,
                    targetStageName: stage.name,
                  });
                }}
                className="flex w-[84vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border border-[#E3E8E5] bg-[#F7F8F7] sm:w-72"
              >
                <div className="border-b border-[#E3E8E5] bg-white px-3.5 py-3 rounded-t-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: stage.color_hex }}
                      />
                      <span className="text-xs font-bold text-[#17231D]">{stage.name}</span>
                    </div>
                    <span className="rounded-full bg-[#F7F8F7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#17231D]">
                      {stageLeads.length}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#718078]">{formatInr(stageSum)}</p>
                </div>

                <div className="flex-1 space-y-2.5 p-2.5">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDragLeadId(lead.id)}
                      className="cursor-grab rounded-lg border border-[#E3E8E5] bg-white p-3 shadow-sm hover:border-[#145C43] active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="font-mono text-[11px] font-bold text-[#0B3D2E] hover:underline"
                        >
                          {lead.lead_code}
                        </Link>
                        <span className="font-mono text-xs font-bold text-[#17231D]">
                          {formatInr(lead.estimated_budget)}
                        </span>
                      </div>
                      <Link
                        to={`/leads/${lead.id}`}
                        className="mt-1 block text-sm font-semibold text-[#17231D] hover:text-[#145C43]"
                      >
                        {lead.business_name}
                      </Link>
                      <p className="mt-0.5 text-xs text-[#718078]">{lead.service_required}</p>
                      <div className="mt-2.5 flex items-center justify-between border-t border-[#F0F3F1] pt-2 text-[11px] text-[#718078]">
                        <span>{lead.assigned_to_name}</span>
                        {lead.next_follow_up_at && (
                          <span className="inline-flex items-center gap-1 text-[#0B3D2E]">
                            <CalendarClock className="h-3 w-3" />
                            {formatIstDate(lead.next_follow_up_at)}
                          </span>
                        )}
                      </div>
                      {/* Touch-friendly Stage Switcher for Mobile/Tablet */}
                      <div className="mt-2 lg:hidden">
                        <select
                          aria-label="Move stage"
                          value={lead.stage_slug}
                          onChange={(e) => {
                            const target = stages.find((s) => s.slug === e.target.value);
                            if (target && target.slug !== lead.stage_slug) {
                              setDealValue(String(lead.estimated_budget ?? 0));
                              setPendingMove({
                                lead,
                                targetStageSlug: target.slug,
                                targetStageName: target.name,
                              });
                            }
                          }}
                          className="input-field min-h-[30px] py-1 text-[11px]"
                        >
                          {stages.map((st) => (
                            <option key={st.slug} value={st.slug}>
                              Move → {st.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="rounded-lg border border-dashed border-[#E3E8E5] py-8 text-center text-xs text-[#718078]">
                      Drop lead here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                <th className="px-4 py-3">Lead ID</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Deal Value</th>
                <th className="px-4 py-3">Won Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8E5]">
              {leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#F7F8F7]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0B3D2E]">
                    <Link to={`/leads/${lead.id}`}>{lead.lead_code}</Link>
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#17231D]">{lead.business_name}</td>
                  <td className="px-4 py-3 text-[#718078]">{lead.service_required}</td>
                  <td className="px-4 py-3">{lead.assigned_to_name}</td>
                  <td className="px-4 py-3">
                    <select
                      value={lead.stage_slug}
                      onChange={(e) => {
                        const target = stages.find((s) => s.slug === e.target.value);
                        if (target && target.slug !== lead.stage_slug) {
                          setDealValue(String(lead.estimated_budget ?? 0));
                          setPendingMove({
                            lead,
                            targetStageSlug: target.slug,
                            targetStageName: target.name,
                          });
                        }
                      }}
                      className="input-field w-auto py-1 text-xs"
                    >
                      {stages.map((st) => (
                        <option key={st.slug} value={st.slug}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold">
                    {formatInr(lead.estimated_budget)}
                  </td>
                  <td className="px-4 py-3 text-[#718078]">{formatIstDate(lead.won_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingMove)}
        title="Confirm Stage Transition"
        message={`Move ${pendingMove?.lead.lead_code} (${pendingMove?.lead.business_name}) to "${pendingMove?.targetStageName}"?`}
        confirmLabel="Confirm Stage Move"
        danger={pendingMove?.targetStageSlug === 'lost'}
        isPending={stageMutation.isPending}
        onCancel={() => {
          setPendingMove(null);
          setLostReason('');
        }}
        onConfirm={() => stageMutation.mutate()}
      >
        <div className="space-y-3">
          {pendingMove?.targetStageSlug === 'lost' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-red-700">
                Mandatory Lost Reason *
              </label>
              <textarea
                rows={2}
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                placeholder="Reason why this deal was lost..."
                className="input-field border-red-200"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#17231D]">
              Deal Value (₹)
            </label>
            <input
              type="number"
              min={0}
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
              className="input-field"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
