import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowUpDown,
  Download,
  ExternalLink,
  Filter,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ImportLeadsModal } from '../components/leads/ImportLeadsModal';
import { NewLeadModal } from '../components/leads/NewLeadModal';
import { ConfirmDialog, EmptyState, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadFile } from '../lib/api';
import { formatInr, formatIstDate, formatIstDateTime } from '../lib/format';
import type { AuthUser, Lead } from '../types/crm';

function toWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}`;
}

export function LeadsPage() {
  const { user, meta } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [stageSlug, setStageSlug] = useState('');
  const [source, setSource] = useState('');
  const [service, setService] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssigneeId, setBulkAssigneeId] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<Lead | null>(null);
  const [archiveReason, setArchiveReason] = useState('');

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: isAdmin,
  });

  const params = new URLSearchParams({
    page: String(page),
    pageSize: '20',
    sortBy,
    sortDir,
  });
  if (search.trim()) params.set('search', search.trim());
  if (stageSlug) params.set('stageSlug', stageSlug);
  if (source) params.set('source', source);
  if (service) params.set('service', service);
  if (assignedTo) params.set('assignedTo', assignedTo);
  if (includeArchived && isAdmin) params.set('includeArchived', 'true');

  const { data, isLoading } = useQuery({
    queryKey: [
      'leads',
      search,
      stageSlug,
      source,
      service,
      assignedTo,
      includeArchived,
      sortBy,
      sortDir,
      page,
    ],
    queryFn: () =>
      apiFetch<{
        items: Lead[];
        pagination: { page: number; pageSize: number; total: number; totalPages: number };
      }>(`/api/leads?${params.toString()}`),
  });

  const bulkAssignMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ reassignedCount: number }>('/api/leads/bulk-assign', {
        method: 'POST',
        body: JSON.stringify({
          leadIds: selectedIds,
          assignedTo: bulkAssigneeId,
          reason: 'Bulk assignment from Leads table',
        }),
      }),
    onSuccess: (res) => {
      showToast(`Reassigned ${res.reassignedCount} leads`);
      setSelectedIds([]);
      setBulkAssigneeId('');
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
    onError: (err) => showToast('Bulk assignment failed', 'error', err.message),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiFetch(`/api/leads/${id}/archive`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      showToast('Lead archived safely');
      setArchiveTarget(null);
      setArchiveReason('');
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => showToast('Archive failed', 'error', err.message),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/leads/${id}/restore`, {
        method: 'POST',
      }),
    onSuccess: () => {
      showToast('Lead restored to active list');
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const leads = data?.items ?? [];
  const pagination = data?.pagination;
  const activeFilterCount = [stageSlug, source, service, assignedTo, includeArchived ? '1' : ''].filter(
    Boolean
  ).length;

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    const expParams = new URLSearchParams(params);
    expParams.set('format', format);
    await downloadFile(`/api/leads/export?${expParams.toString()}`, `techlifa-leads.${format}`);
    showToast(`Exported leads (${format.toUpperCase()})`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17231D]">
            {isAdmin ? 'All Company Leads' : 'My Assigned Leads'}
          </h1>
          <p className="text-sm text-[#718078]">
            {pagination ? `${pagination.total} leads matching current view` : 'Loading leads...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => handleExport('csv')} className="btn-secondary py-1.5 text-xs">
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span> CSV
          </button>
          <button onClick={() => handleExport('xlsx')} className="btn-secondary py-1.5 text-xs">
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span> Excel
          </button>
          <button onClick={() => setImportOpen(true)} className="btn-secondary py-1.5 text-xs">
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button onClick={() => setNewLeadOpen(true)} className="btn-primary py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            Add New Lead
          </button>
        </div>
      </div>

      {/* Search + Collapsible Mobile Filters */}
      <div className="card-surface space-y-3 p-3.5 sm:p-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#718078]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search TL-ID, business, contact, phone, email, city..."
              className="input-field pl-9"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="btn-secondary px-3 text-xs lg:hidden"
          >
            <Filter className="h-3.5 w-3.5" />
            {activeFilterCount > 0 ? `(${activeFilterCount})` : 'Filter'}
          </button>
        </div>

        <div
          className={`${
            mobileFiltersOpen ? 'grid' : 'hidden'
          } grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center`}
        >
          <select
            value={stageSlug}
            onChange={(e) => {
              setStageSlug(e.target.value);
              setPage(1);
            }}
            className="input-field lg:w-auto"
          >
            <option value="">All Stages</option>
            {(meta?.stages ?? []).map((st) => (
              <option key={st.slug} value={st.slug}>
                {st.name}
              </option>
            ))}
          </select>

          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            className="input-field lg:w-auto"
          >
            <option value="">All Sources</option>
            {(meta?.sources ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              setPage(1);
            }}
            className="input-field lg:w-auto"
          >
            <option value="">All Services</option>
            {(meta?.services ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {isAdmin && (
            <>
              <select
                value={assignedTo}
                onChange={(e) => {
                  setAssignedTo(e.target.value);
                  setPage(1);
                }}
                className="input-field lg:w-auto"
              >
                <option value="">All Assignees</option>
                {(usersData?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 px-1 text-xs font-medium text-[#718078]">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="rounded border-[#E3E8E5] text-[#0B3D2E]"
                />
                Show Archived
              </label>
            </>
          )}
        </div>
      </div>

      {/* Bulk Assign Toolbar for Super Admin */}
      {isAdmin && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C9A86A] bg-[#C9A86A]/10 px-4 py-3">
          <span className="text-sm font-semibold text-[#17231D]">
            {selectedIds.length} lead(s) selected for bulk assignment
          </span>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <select
              value={bulkAssigneeId}
              onChange={(e) => setBulkAssigneeId(e.target.value)}
              className="input-field flex-1 sm:w-auto"
            >
              <option value="">Select Employee...</option>
              {(usersData?.users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <button
              disabled={!bulkAssigneeId || bulkAssignMutation.isPending}
              onClick={() => bulkAssignMutation.mutate()}
              className="btn-primary shrink-0 py-1.5 text-xs"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Assign
            </button>
          </div>
        </div>
      )}

      {/* Leads Content */}
      {isLoading ? (
        <TableSkeleton />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No leads found"
          description="Add a single lead or bulk import from CSV / Excel to populate your CRM."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => setImportOpen(true)} className="btn-secondary">
                <Upload className="h-4 w-4" />
                Import CSV / Excel
              </button>
              <button onClick={() => setNewLeadOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" />
                Add New Lead
              </button>
            </div>
          }
        />
      ) : (
        <>
          {/* Mobile & Tablet Card View */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className={`card-surface flex flex-col justify-between p-4 ${
                  lead.is_archived ? 'opacity-60' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, lead.id]
                                : prev.filter((id) => id !== lead.id)
                            )
                          }
                        />
                      )}
                      <Link
                        to={`/leads/${lead.id}`}
                        className="rounded bg-[#0B3D2E]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#0B3D2E]"
                      >
                        {lead.lead_code}
                      </Link>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: lead.stage_color }}
                    >
                      {lead.stage_name}
                    </span>
                  </div>

                  <Link
                    to={`/leads/${lead.id}`}
                    className="mt-2.5 block text-base font-bold text-[#17231D] hover:text-[#145C43]"
                  >
                    {lead.business_name}
                  </Link>
                  <p className="mt-0.5 text-xs text-[#718078]">
                    {lead.contact_person || 'No contact name'} • {lead.service_required}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-[#F7F8F7] p-2.5 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#718078]">Est. Value</p>
                      <p className="font-mono font-bold tabular-nums text-[#17231D]">
                        {formatInr(lead.estimated_budget)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#718078]">Assigned To</p>
                      <p className="truncate font-semibold text-[#0B3D2E]">{lead.assigned_to_name}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#718078]">Source</p>
                      <p className="text-[#17231D]">{lead.lead_source}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#718078]">Follow-up</p>
                      <p className="truncate text-[#17231D]">
                        {lead.next_follow_up_at ? formatIstDate(lead.next_follow_up_at) : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E3E8E5] pt-3">
                  <div className="flex items-center gap-1.5">
                    {lead.phone ? (
                      <>
                        <a
                          href={`tel:${lead.phone}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E3E8E5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B3D2E] hover:bg-[#F7F8F7]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call
                        </a>
                        <a
                          href={toWhatsAppUrl(lead.phone)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#145C43] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WA
                        </a>
                      </>
                    ) : (
                      <span className="text-[11px] italic text-[#718078]">No phone</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isAdmin && !lead.is_archived && (
                      <button
                        onClick={() => setArchiveTarget(lead)}
                        className="rounded-lg border border-[#E3E8E5] p-1.5 text-red-600 hover:bg-red-50"
                        title="Archive Lead"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <Link
                      to={`/leads/${lead.id}`}
                      className="btn-primary min-h-[32px] px-3 py-1 text-xs"
                    >
                      Open
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="card-surface hidden overflow-hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase tracking-wider text-[#718078]">
                    {isAdmin && (
                      <th className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={leads.length > 0 && selectedIds.length === leads.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? leads.map((l) => l.id) : [])
                          }
                        />
                      </th>
                    )}
                    <th className="cursor-pointer px-3 py-3" onClick={() => toggleSort('leadCode')}>
                      <span className="inline-flex items-center gap-1">
                        Lead ID <ArrowUpDown className="h-3 w-3" />
                      </span>
                    </th>
                    <th className="cursor-pointer px-3 py-3" onClick={() => toggleSort('businessName')}>
                      Business
                    </th>
                    <th className="px-3 py-3">Contact</th>
                    <th className="px-3 py-3">Phone</th>
                    <th className="px-3 py-3">Source</th>
                    <th className="px-3 py-3">Created By</th>
                    <th className="px-3 py-3">Assigned To</th>
                    <th className="px-3 py-3">Service</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="cursor-pointer px-3 py-3" onClick={() => toggleSort('lastContactAt')}>
                      Last Contact
                    </th>
                    <th className="cursor-pointer px-3 py-3" onClick={() => toggleSort('nextFollowUpAt')}>
                      Next Follow-up
                    </th>
                    <th className="cursor-pointer px-3 py-3" onClick={() => toggleSort('estimatedBudget')}>
                      Est. Value
                    </th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8E5]">
                  {leads.map((lead) => (
                    <tr
                      key={lead.id}
                      className={`transition-colors hover:bg-[#F7F8F7]/80 ${
                        lead.is_archived ? 'opacity-60' : ''
                      }`}
                    >
                      {isAdmin && (
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(lead.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, lead.id]
                                  : prev.filter((id) => id !== lead.id)
                              )
                            }
                          />
                        </td>
                      )}
                      <td className="px-3 py-3 font-mono font-semibold text-[#0B3D2E]">
                        <Link to={`/leads/${lead.id}`} className="hover:underline">
                          {lead.lead_code}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="font-semibold text-[#17231D] hover:text-[#145C43]"
                        >
                          {lead.business_name}
                        </Link>
                        {lead.business_location && (
                          <p className="text-[11px] text-[#718078]">{lead.business_location}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#17231D]">{lead.contact_person ?? '—'}</td>
                      <td className="px-3 py-3 font-mono text-[#17231D]">
                        {lead.phone ? (
                          <a href={`tel:${lead.phone}`} className="hover:text-[#145C43] hover:underline">
                            {lead.phone}
                          </a>
                        ) : (
                          <span className="text-[#718078]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#718078]">{lead.lead_source}</td>
                      <td className="px-3 py-3 font-medium text-[#17231D]">{lead.created_by_name}</td>
                      <td className="px-3 py-3 font-medium text-[#0B3D2E]">{lead.assigned_to_name}</td>
                      <td className="px-3 py-3 text-[#718078]">{lead.service_required}</td>
                      <td className="px-3 py-3">
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: lead.stage_color }}
                        >
                          {lead.stage_name}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[#718078]">
                        {formatIstDate(lead.last_contact_at)}
                      </td>
                      <td className="px-3 py-3 text-[#718078]">
                        {lead.next_follow_up_at ? formatIstDateTime(lead.next_follow_up_at) : '—'}
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold tabular-nums text-[#17231D]">
                        {formatInr(lead.estimated_budget)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/leads/${lead.id}`}
                            className="rounded-md border border-[#E3E8E5] p-1.5 text-[#0B3D2E] hover:bg-[#F7F8F7]"
                            title="Open Lead Detail"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          {isAdmin && !lead.is_archived && (
                            <button
                              onClick={() => setArchiveTarget(lead)}
                              className="rounded-md border border-[#E3E8E5] p-1.5 text-red-600 hover:bg-red-50"
                              title="Archive Lead"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && lead.is_archived === 1 && (
                            <button
                              onClick={() => restoreMutation.mutate(lead.id)}
                              className="rounded-md border border-[#E3E8E5] p-1.5 text-[#145C43] hover:bg-emerald-50"
                              title="Restore Lead"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="card-surface flex items-center justify-between px-4 py-3 text-xs text-[#718078]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} leads)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-secondary min-h-[32px] py-1 text-xs"
                >
                  Previous
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary min-h-[32px] py-1 text-xs"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <NewLeadModal open={newLeadOpen} onClose={() => setNewLeadOpen(false)} />
      <ImportLeadsModal open={importOpen} onClose={() => setImportOpen(false)} />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive ${archiveTarget?.lead_code}?`}
        message={`Archiving hides ${archiveTarget?.business_name} from active lists while preserving its complete history and audit trail.`}
        confirmLabel="Archive Lead"
        danger
        isPending={archiveMutation.isPending}
        onCancel={() => {
          setArchiveTarget(null);
          setArchiveReason('');
        }}
        onConfirm={() => {
          if (archiveTarget) {
            archiveMutation.mutate({ id: archiveTarget.id, reason: archiveReason });
          }
        }}
      >
        <input
          type="text"
          value={archiveReason}
          onChange={(e) => setArchiveReason(e.target.value)}
          placeholder="Optional archive reason..."
          className="input-field"
        />
      </ConfirmDialog>
    </div>
  );
}
