import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, CheckCircle2, Clock, Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatIstDateTime } from '../lib/format';
import type { AuthUser, FollowUpItem, Lead } from '../types/crm';

const BUCKETS = [
  { key: 'today', label: "Today's Follow-ups" },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
] as const;

export function FollowUpsPage() {
  const { user, meta } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [bucket, setBucket] = useState<'today' | 'upcoming' | 'overdue' | 'completed' | 'all'>('all');
  const [assignedTo, setAssignedTo] = useState('');
  const [priority, setPriority] = useState('');

  const [completeTarget, setCompleteTarget] = useState<FollowUpItem | null>(null);
  const [completeType, setCompleteType] = useState('Phone Call');
  const [completeOutcome, setCompleteOutcome] = useState('');
  const [completeNextAt, setCompleteNextAt] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState<FollowUpItem | null>(null);
  const [rescheduleDue, setRescheduleDue] = useState('');
  const [rescheduleNotes, setRescheduleNotes] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [newLeadId, setNewLeadId] = useState('');
  const [newDueAt, setNewDueAt] = useState('');
  const [newPriority, setNewPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [newNotes, setNewNotes] = useState('');

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: isAdmin,
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'followup-select'],
    queryFn: () => apiFetch<{ items: Lead[] }>('/api/leads?page=1&pageSize=100'),
    enabled: newOpen,
  });

  const params = new URLSearchParams({ bucket });
  if (assignedTo) params.set('assignedTo', assignedTo);
  if (priority) params.set('priority', priority);

  const { data, isLoading } = useQuery({
    queryKey: ['follow-ups', bucket, assignedTo, priority],
    queryFn: () => apiFetch<{ items: FollowUpItem[] }>(`/api/follow-ups?${params.toString()}`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['follow-ups'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
  };

  const completeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/follow-ups/${completeTarget!.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          activityType: completeType,
          outcomeDescription: completeOutcome,
          nextFollowUpAt: completeNextAt ? new Date(completeNextAt).toISOString() : null,
        }),
      }),
    onSuccess: () => {
      showToast('Follow-up completed & activity recorded');
      setCompleteTarget(null);
      setCompleteOutcome('');
      setCompleteNextAt('');
      invalidate();
    },
    onError: (err) => showToast('Cannot complete follow-up', 'error', err.message),
  });

  const rescheduleMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/follow-ups/${rescheduleTarget!.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          dueAt: new Date(rescheduleDue).toISOString(),
          notes: rescheduleNotes || undefined,
        }),
      }),
    onSuccess: () => {
      showToast('Follow-up rescheduled');
      setRescheduleTarget(null);
      setRescheduleDue('');
      setRescheduleNotes('');
      invalidate();
    },
    onError: (err) => showToast('Reschedule failed', 'error', err.message),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/follow-ups', {
        method: 'POST',
        body: JSON.stringify({
          leadId: newLeadId,
          dueAt: new Date(newDueAt).toISOString(),
          priority: newPriority,
          notes: newNotes,
        }),
      }),
    onSuccess: () => {
      showToast('Follow-up scheduled');
      setNewOpen(false);
      setNewLeadId('');
      setNewDueAt('');
      setNewNotes('');
      invalidate();
    },
    onError: (err) => showToast('Failed to schedule follow-up', 'error', err.message),
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Follow-Up Center</h1>
          <p className="text-sm text-[#718078]">
            Never miss a prospect callback. Completing a follow-up always logs an activity record.
          </p>
        </div>
        <button onClick={() => setNewOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" />
          Schedule Follow-up
        </button>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-xl border border-[#E3E8E5] bg-white p-1">
          {BUCKETS.map((b) => (
            <button
              key={b.key}
              onClick={() => setBucket(b.key)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                bucket === b.key
                  ? 'bg-[#0B3D2E] text-white'
                  : 'text-[#718078] hover:bg-[#F7F8F7] hover:text-[#17231D]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="input-field w-auto"
            >
              <option value="">All Employees</option>
              {(usersData?.users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="input-field w-auto"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No follow-ups in this view"
          description="Schedule a follow-up or switch tabs to review completed and upcoming callbacks."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className={`card-surface p-4 ${
                item.is_overdue ? 'border-red-300 bg-red-50/30' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/leads/${item.lead_id}`}
                      className="font-mono text-xs font-bold text-[#0B3D2E] hover:underline"
                    >
                      {item.lead_code}
                    </Link>
                    <Link
                      to={`/leads/${item.lead_id}`}
                      className="text-sm font-bold text-[#17231D] hover:text-[#145C43]"
                    >
                      {item.business_name}
                    </Link>
                  </div>
                  <p className="mt-0.5 text-xs text-[#718078]">
                    {item.contact_person || 'No contact name'} •{' '}
                    <a href={`tel:${item.phone}`} className="font-mono font-semibold text-[#0B3D2E] hover:underline">
                      {item.phone}
                    </a>{' '}
                    • Owner: <span className="font-semibold text-[#17231D]">{item.assigned_to_name}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      item.priority === 'URGENT'
                        ? 'bg-red-100 text-red-800'
                        : item.priority === 'HIGH'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#F7F8F7] text-[#718078]'
                    }`}
                  >
                    {item.priority}
                  </span>
                  {item.is_overdue && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      <AlertCircle className="h-3 w-3" /> OVERDUE
                    </span>
                  )}
                </div>
              </div>

              {item.notes && (
                <p className="mt-2.5 rounded-lg bg-[#F7F8F7] px-3 py-2 text-xs text-[#17231D]">
                  {item.notes}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E8E5] pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17231D]">
                  <Clock className="h-3.5 w-3.5 text-[#145C43]" />
                  {formatIstDateTime(item.due_at)}
                </span>

                {item.status === 'PENDING' ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setRescheduleTarget(item)}
                      className="btn-secondary py-1 text-xs"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Reschedule
                    </button>
                    <button
                      onClick={() => setCompleteTarget(item)}
                      className="btn-primary py-1 text-xs"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Mark Completed
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#145C43]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed {formatIstDateTime(item.completed_at)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mark Completed Modal (Activity Required!) */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#17231D]">
              Complete Follow-up: {completeTarget.business_name}
            </h3>
            <p className="mt-1 text-xs text-[#718078]">
              An activity record is mandatory to mark this follow-up completed.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Activity Type</label>
                <select
                  value={completeType}
                  onChange={(e) => setCompleteType(e.target.value)}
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
                <label className="mb-1 block text-xs font-semibold">
                  Outcome / Activity Notes *
                </label>
                <textarea
                  rows={3}
                  value={completeOutcome}
                  onChange={(e) => setCompleteOutcome(e.target.value)}
                  placeholder="Describe what was discussed or decided..."
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Schedule Next Follow-up (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={completeNextAt}
                  onChange={(e) => setCompleteNextAt(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCompleteTarget(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={completeOutcome.trim().length < 3 || completeMutation.isPending}
                onClick={() => completeMutation.mutate()}
                className="btn-primary"
              >
                {completeMutation.isPending ? 'Saving...' : 'Complete & Log Activity'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#17231D]">
              Reschedule: {rescheduleTarget.business_name}
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">New Date & Time *</label>
                <input
                  type="datetime-local"
                  value={rescheduleDue}
                  onChange={(e) => setRescheduleDue(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Notes</label>
                <textarea
                  rows={2}
                  value={rescheduleNotes}
                  onChange={(e) => setRescheduleNotes(e.target.value)}
                  placeholder="Reason for rescheduling..."
                  className="input-field"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setRescheduleTarget(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={!rescheduleDue || rescheduleMutation.isPending}
                onClick={() => rescheduleMutation.mutate()}
                className="btn-primary"
              >
                {rescheduleMutation.isPending ? 'Saving...' : 'Save New Time'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule New Follow-up Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#17231D]">Schedule Follow-up</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Lead *</label>
                <select
                  value={newLeadId}
                  onChange={(e) => setNewLeadId(e.target.value)}
                  className="input-field"
                >
                  <option value="">Select lead...</option>
                  {(leadsData?.items ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.lead_code} — {l.business_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Due Date & Time *</label>
                <input
                  type="datetime-local"
                  value={newDueAt}
                  onChange={(e) => setNewDueAt(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                  }
                  className="input-field"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Follow-up Notes</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setNewOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={!newLeadId || !newDueAt || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Scheduling...' : 'Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
