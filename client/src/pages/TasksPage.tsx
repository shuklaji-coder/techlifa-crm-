import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatIstDateTime } from '../lib/format';
import type { AuthUser, EmployeeTask, Lead } from '../types/crm';

export function TasksPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: user?.canAccessContentTasks ? 'CLIENT_COMMUNICATION' : 'GENERAL',
    assignedTo: String(user?.id ?? ''),
    leadId: '',
    dueAt: '',
    priority: 'MEDIUM',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['tasks', categoryFilter],
    queryFn: () =>
      apiFetch<{ items: EmployeeTask[] }>(
        `/api/tasks${categoryFilter ? `?category=${categoryFilter}` : ''}`
      ),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: isAdmin || Boolean(user?.canAccessContentTasks),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'tasks'],
    queryFn: () => apiFetch<{ items: Lead[] }>('/api/leads?page=1&pageSize=100'),
    enabled: modalOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          description: form.description || null,
          category: form.category,
          assignedTo: form.assignedTo || undefined,
          leadId: form.leadId || null,
          dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
          priority: form.priority,
        }),
      }),
    onSuccess: () => {
      showToast('Task created');
      setModalOpen(false);
      setForm({ ...form, title: '', description: '', leadId: '', dueAt: '' });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
    onError: (err) => showToast('Failed to create task', 'error', err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'TODO' | 'IN_PROGRESS' | 'DONE' }) =>
      apiFetch(`/api/tasks/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      showToast('Task status updated');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const tasks = data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">
            {user?.canAccessContentTasks
              ? 'Content Creation & Client Communication'
              : 'My Action Tasks'}
          </h1>
          <p className="text-sm text-[#718078]">
            Manage proposal decks, onboarding client messaging, content assets, and deliverables.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="">All Categories</option>
            <option value="CONTENT_CREATION">Content Creation</option>
            <option value="CLIENT_COMMUNICATION">Client Communication</option>
            <option value="FOLLOW_UP">Follow-up</option>
            <option value="GENERAL">General</option>
          </select>
          <button onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks yet"
          description="Create content creation or client communication tasks linked to your leads."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <div key={task.id} className="card-surface flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0B3D2E]/10 px-2 py-0.5 text-[10px] font-bold text-[#0B3D2E]">
                    {task.category.replace('_', ' ')}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      task.priority === 'HIGH' || task.priority === 'URGENT'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-[#F7F8F7] text-[#718078]'
                    }`}
                  >
                    {task.priority}
                  </span>
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-[#17231D]">{task.title}</h3>
                {task.description && (
                  <p className="mt-1 text-xs text-[#718078]">{task.description}</p>
                )}
                {task.lead_id && (
                  <Link
                    to={`/leads/${task.lead_id}`}
                    className="mt-2 inline-block font-mono text-xs font-semibold text-[#145C43] hover:underline"
                  >
                    {task.lead_code} • {task.business_name}
                  </Link>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E3E8E5] pt-3">
                <div className="text-[11px] text-[#718078]">
                  <p className="font-semibold text-[#17231D]">{task.assigned_to_name}</p>
                  {task.due_at && <p>Due {formatIstDateTime(task.due_at)}</p>}
                </div>
                <select
                  value={task.status}
                  onChange={(e) =>
                    statusMutation.mutate({
                      id: task.id,
                      status: e.target.value as 'TODO' | 'IN_PROGRESS' | 'DONE',
                    })
                  }
                  className="input-field w-auto py-1 text-xs font-semibold"
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#17231D]">Create Task</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Title *</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="input-field"
                  placeholder="e.g., Prepare proposal deck for clinic website"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="input-field"
                >
                  <option value="CONTENT_CREATION">Content Creation</option>
                  <option value="CLIENT_COMMUNICATION">Client Communication</option>
                  <option value="FOLLOW_UP">Follow-up</option>
                  <option value="GENERAL">General</option>
                </select>
              </div>
              {(isAdmin || user?.canAccessContentTasks) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Assign To</label>
                  <select
                    value={form.assignedTo}
                    onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                    className="input-field"
                  >
                    {(usersData?.users ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold">Linked Lead (Optional)</label>
                <select
                  value={form.leadId}
                  onChange={(e) => setForm({ ...form, leadId: e.target.value })}
                  className="input-field"
                >
                  <option value="">None</option>
                  {(leadsData?.items ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.lead_code} — {l.business_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Due At</label>
                  <input
                    type="datetime-local"
                    value={form.dueAt}
                    onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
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
                <label className="mb-1 block text-xs font-semibold">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={form.title.trim().length < 3 || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Saving...' : 'Create Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
