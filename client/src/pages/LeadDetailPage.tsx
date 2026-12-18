import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  Edit3,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  User,
  UserCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatInr, formatIstDateTime } from '../lib/format';
import type { AuthUser, LeadDetailResponse } from '../types/crm';

export function LeadDetailPage() {
  const { id } = useParams();
  const { user, meta } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [activityType, setActivityType] = useState('Phone Call');
  const [activityDesc, setActivityDesc] = useState('');
  const [nextFollowUpAt, setNextFollowUpAt] = useState('');
  const [followUpPriority, setFollowUpPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');

  const [pendingStageSlug, setPendingStageSlug] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState('');
  const [dealValueInput, setDealValueInput] = useState('');

  const [reassignTo, setReassignTo] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    email: '',
    websiteUrl: '',
    businessCategory: '',
    businessLocation: '',
    estimatedBudget: '0',
    initialNotes: '',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => apiFetch<LeadDetailResponse>(`/api/leads/${id}`),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: isAdmin,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['lead', id] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
  };

  const addActivityMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/leads/${id}/activities`, {
        method: 'POST',
        body: JSON.stringify({
          activityType,
          description: activityDesc,
          nextFollowUpAt: nextFollowUpAt ? new Date(nextFollowUpAt).toISOString() : null,
          followUpPriority,
        }),
      }),
    onSuccess: () => {
      showToast('Activity logged to timeline');
      setActivityDesc('');
      setNextFollowUpAt('');
      invalidateAll();
    },
    onError: (err) => showToast('Failed to log activity', 'error', err.message),
  });

  const stageMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/leads/${id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          stageSlug: pendingStageSlug,
          lostReason: pendingStageSlug === 'lost' ? lostReason : undefined,
          dealValue: dealValueInput ? Number(dealValueInput) : undefined,
        }),
      }),
    onSuccess: () => {
      showToast('Pipeline stage updated');
      setPendingStageSlug(null);
      setLostReason('');
      setDealValueInput('');
      invalidateAll();
    },
    onError: (err) => showToast('Stage update failed', 'error', err.message),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/leads/${id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignedTo: reassignTo,
          reason: reassignReason || 'Reassigned from Lead Detail',
        }),
      }),
    onSuccess: () => {
      showToast('Lead reassigned');
      setReassignTo('');
      setReassignReason('');
      invalidateAll();
    },
    onError: (err) => showToast('Reassignment failed', 'error', err.message),
  });

  const editMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/leads/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          businessName: editForm.businessName,
          contactPerson: editForm.contactPerson || null,
          phone: editForm.phone,
          email: editForm.email || null,
          websiteUrl: editForm.websiteUrl || null,
          businessCategory: editForm.businessCategory || null,
          businessLocation: editForm.businessLocation || null,
          estimatedBudget: Number(editForm.estimatedBudget || 0),
          initialNotes: editForm.initialNotes || null,
        }),
      }),
    onSuccess: () => {
      showToast('Lead details updated');
      setEditOpen(false);
      invalidateAll();
    },
    onError: (err) => showToast('Update failed', 'error', err.message),
  });

  if (isLoading) return <TableSkeleton rows={6} />;

  if (error || !data) {
    return (
      <div className="card-surface p-8 text-center">
        <h2 className="text-lg font-bold text-[#17231D]">Unable to load lead</h2>
        <p className="mt-1 text-sm text-[#718078]">
          {error instanceof Error ? error.message : 'Lead not found or access denied.'}
        </p>
        <Link to="/leads" className="btn-primary mt-4 inline-flex">
          Back to Leads
        </Link>
      </div>
    );
  }

  const { lead, activities, followUps, deal } = data;

  const openEditModal = () => {
    setEditForm({
      businessName: lead.business_name,
      contactPerson: lead.contact_person ?? '',
      phone: lead.phone,
      email: lead.email ?? '',
      websiteUrl: lead.website_url ?? '',
      businessCategory: lead.business_category ?? '',
      businessLocation: lead.business_location ?? '',
      estimatedBudget: String(lead.estimated_budget ?? 0),
      initialNotes: lead.initial_notes ?? '',
    });
    setEditOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <Link
            to="/leads"
            className="mt-0.5 rounded-lg border border-[#E3E8E5] bg-white p-2 text-[#17231D] hover:bg-[#F7F8F7]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#0B3D2E] px-2 py-0.5 font-mono text-xs font-bold text-white">
                {lead.lead_code}
              </span>
              <h1 className="text-2xl font-bold text-[#17231D]">{lead.business_name}</h1>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                style={{ backgroundColor: lead.stage_color }}
              >
                {lead.stage_name}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#718078]">
              Created by <span className="font-semibold text-[#17231D]">{lead.created_by_name}</span> on{' '}
              {formatIstDateTime(lead.created_at)} • Assigned to{' '}
              <span className="font-semibold text-[#0B3D2E]">{lead.assigned_to_name}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={openEditModal} className="btn-secondary py-1.5 text-xs">
            <Edit3 className="h-3.5 w-3.5" />
            Edit Info
          </button>
          <select
            value={lead.stage_slug}
            onChange={(e) => {
              if (e.target.value !== lead.stage_slug) {
                setDealValueInput(String(lead.estimated_budget ?? 0));
                setPendingStageSlug(e.target.value);
              }
            }}
            className="input-field w-auto font-semibold"
          >
            {(meta?.stages ?? []).map((st) => (
              <option key={st.slug} value={st.slug}>
                Stage: {st.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Business & Contact details */}
        <div className="space-y-5">
          <div className="card-surface p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#718078]">
              Business & Contact Profile
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div>
                  <dt className="text-xs text-[#718078]">Contact Person</dt>
                  <dd className="font-medium text-[#17231D]">{lead.contact_person || 'Not specified'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div className="flex-1">
                  <dt className="text-xs text-[#718078]">Phone</dt>
                  <dd className="flex flex-wrap items-center gap-2 font-mono font-semibold text-[#17231D]">
                    {lead.phone ? (
                      <>
                        <span>{lead.phone}</span>
                        <a
                          href={`tel:${lead.phone}`}
                          className="rounded border border-[#E3E8E5] bg-[#F7F8F7] px-2 py-0.5 font-sans text-[11px] font-semibold text-[#0B3D2E] hover:bg-white"
                        >
                          Call
                        </a>
                        <a
                          href={`https://wa.me/${
                            lead.phone.replace(/\D/g, '').length === 10
                              ? `91${lead.phone.replace(/\D/g, '')}`
                              : lead.phone.replace(/\D/g, '')
                          }`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-[#145C43] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      </>
                    ) : (
                      <span className="font-sans text-xs font-normal italic text-[#718078]">
                        Not provided
                      </span>
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div>
                  <dt className="text-xs text-[#718078]">Email</dt>
                  <dd className="text-[#17231D]">{lead.email || '—'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Globe className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div>
                  <dt className="text-xs text-[#718078]">Website</dt>
                  <dd className="text-[#17231D]">
                    {lead.website_url ? (
                      <a
                        href={lead.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#145C43] underline"
                      >
                        {lead.website_url}
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Building2 className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div>
                  <dt className="text-xs text-[#718078]">Category & Service</dt>
                  <dd className="font-medium text-[#17231D]">
                    {lead.business_category || 'General'} • {lead.service_required}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 text-[#145C43]" />
                <div>
                  <dt className="text-xs text-[#718078]">Location & Source</dt>
                  <dd className="text-[#17231D]">
                    {lead.business_location || '—'} ({lead.lead_source})
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#E3E8E5] pt-4">
              <div className="rounded-lg bg-[#F7F8F7] p-3">
                <p className="text-[11px] font-semibold uppercase text-[#718078]">Deal Value</p>
                <p className="mt-1 font-mono text-base font-bold text-[#0B3D2E]">
                  {formatInr(deal?.deal_value ?? lead.estimated_budget)}
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F8F7] p-3">
                <p className="text-[11px] font-semibold uppercase text-[#718078]">Next Follow-up</p>
                <p className="mt-1 text-xs font-semibold text-[#17231D]">
                  {lead.next_follow_up_at ? formatIstDateTime(lead.next_follow_up_at) : 'Not scheduled'}
                </p>
              </div>
            </div>

            {lead.initial_notes && (
              <div className="mt-4 rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] p-3 text-xs text-[#17231D]">
                <p className="font-semibold text-[#718078]">Lead Notes</p>
                <p className="mt-1 whitespace-pre-wrap">{lead.initial_notes}</p>
              </div>
            )}

            {lead.lost_reason && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <p className="font-semibold">Lost Reason</p>
                <p className="mt-0.5">{lead.lost_reason}</p>
              </div>
            )}
          </div>

          {/* Admin Reassignment Card */}
          {isAdmin && (
            <div className="card-surface p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#17231D]">
                <UserCheck className="h-4 w-4 text-[#145C43]" />
                Reassign Lead Ownership
              </h3>
              <div className="mt-3 space-y-2.5">
                <select
                  value={reassignTo}
                  onChange={(e) => setReassignTo(e.target.value)}
                  className="input-field"
                >
                  <option value="">Select new owner...</option>
                  {(usersData?.users ?? []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.designation}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="Reason for reassignment (audit trail)"
                  className="input-field"
                />
                <button
                  disabled={!reassignTo || assignMutation.isPending}
                  onClick={() => assignMutation.mutate()}
                  className="btn-primary w-full py-2 text-xs"
                >
                  {assignMutation.isPending ? 'Reassigning...' : 'Confirm Reassignment'}
                </button>
              </div>
            </div>
          )}

          {/* Lead Follow-ups */}
          <div className="card-surface p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#17231D]">
              <CalendarClock className="h-4 w-4 text-[#145C43]" />
              Scheduled Follow-ups ({followUps.length})
            </h3>
            <div className="mt-3 space-y-2.5">
              {followUps.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#17231D]">{formatIstDateTime(f.due_at)}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        f.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                  {f.notes && <p className="mt-1 text-[#718078]">{f.notes}</p>}
                </div>
              ))}
              {followUps.length === 0 && (
                <p className="text-xs text-[#718078]">No follow-ups scheduled yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right 2 columns: Log Activity + Immutable Timeline */}
        <div className="space-y-5 lg:col-span-2">
          <div className="card-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#17231D]">
              <MessageSquarePlus className="h-4 w-4 text-[#145C43]" />
              Log Outreach / Activity
            </h2>
            <p className="mt-0.5 text-xs text-[#718078]">
              Every call, WhatsApp message, email, or meeting is permanently appended to the timeline.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addActivityMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#17231D]">
                    Activity Type
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="input-field"
                  >
                    {(meta?.activityTypes ?? []).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#17231D]">
                    Next Follow-up (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={nextFollowUpAt}
                    onChange={(e) => setNextFollowUpAt(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#17231D]">
                    Follow-up Priority
                  </label>
                  <select
                    value={followUpPriority}
                    onChange={(e) =>
                      setFollowUpPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                    }
                    className="input-field"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <textarea
                  required
                  rows={3}
                  value={activityDesc}
                  onChange={(e) => setActivityDesc(e.target.value)}
                  placeholder="What happened on the call / message / meeting? Record client feedback, pricing asked, objections..."
                  className="input-field"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addActivityMutation.isPending || activityDesc.trim().length < 2}
                  className="btn-primary"
                >
                  {addActivityMutation.isPending ? 'Saving...' : 'Log Activity'}
                </button>
              </div>
            </form>
          </div>

          <div className="card-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#17231D]">
              <Clock className="h-4 w-4 text-[#145C43]" />
              Immutable Activity Timeline ({activities.length})
            </h2>

            <div className="mt-5 space-y-4">
              {activities.map((act) => (
                <div key={act.id} className="relative flex gap-3.5 pl-2">
                  <div className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#145C43] ring-4 ring-[#0B3D2E]/10" />
                  <div className="flex-1 rounded-xl border border-[#E3E8E5] bg-[#F7F8F7]/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#0B3D2E] px-2 py-0.5 text-[11px] font-semibold text-white">
                          {act.activity_type}
                        </span>
                        <span className="text-xs font-semibold text-[#17231D]">
                          {act.created_by_name}
                        </span>
                        {act.previous_stage_name && act.new_stage_name && (
                          <span className="rounded bg-[#C9A86A]/20 px-2 py-0.5 text-[11px] font-semibold text-[#17231D]">
                            {act.previous_stage_name} → {act.new_stage_name}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#718078]">
                        {formatIstDateTime(act.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-[#17231D]">
                      {act.description}
                    </p>
                    {act.next_follow_up_at && (
                      <p className="mt-1.5 text-xs font-medium text-[#145C43]">
                        Next follow-up scheduled: {formatIstDateTime(act.next_follow_up_at)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Stage Change Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingStageSlug)}
        title="Confirm Pipeline Stage Change"
        message={`Move ${lead.lead_code} (${lead.business_name}) to "${
          meta?.stages.find((s) => s.slug === pendingStageSlug)?.name ?? pendingStageSlug
        }"? This creates a permanent activity log.`}
        confirmLabel="Update Stage"
        danger={pendingStageSlug === 'lost'}
        isPending={stageMutation.isPending}
        onCancel={() => {
          setPendingStageSlug(null);
          setLostReason('');
        }}
        onConfirm={() => stageMutation.mutate()}
      >
        <div className="space-y-3">
          {pendingStageSlug === 'lost' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-red-700">
                Mandatory Lost Reason *
              </label>
              <textarea
                rows={2}
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                placeholder="e.g., Client chose lower-cost agency / project postponed"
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
              value={dealValueInput}
              onChange={(e) => setDealValueInput(e.target.value)}
              className="input-field"
            />
          </div>
        </div>
      </ConfirmDialog>

      {/* Edit Lead Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#17231D]">Edit Lead Profile</h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Business Name</label>
                <input
                  value={editForm.businessName}
                  onChange={(e) => setEditForm({ ...editForm, businessName: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Contact Person</label>
                <input
                  value={editForm.contactPerson}
                  onChange={(e) => setEditForm({ ...editForm, contactPerson: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Phone</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Email</label>
                <input
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Location</label>
                <input
                  value={editForm.businessLocation}
                  onChange={(e) => setEditForm({ ...editForm, businessLocation: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Estimated Value (₹)</label>
                <input
                  type="number"
                  value={editForm.estimatedBudget}
                  onChange={(e) => setEditForm({ ...editForm, estimatedBudget: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-xs font-semibold">Notes</label>
              <textarea
                rows={3}
                value={editForm.initialNotes}
                onChange={(e) => setEditForm({ ...editForm, initialNotes: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={editMutation.isPending}
                onClick={() => editMutation.mutate()}
                className="btn-primary"
              >
                {editMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
