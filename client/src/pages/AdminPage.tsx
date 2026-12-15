import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck, Users } from 'lucide-react';
import { TableSkeleton } from '../components/ui/CommonUi';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatIstDateTime } from '../lib/format';
import type { AuditLogItem, AuthUser } from '../types/crm';

export function AdminPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'team' | 'audit'>('team');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    designation: '',
    role: 'EMPLOYEE' as 'EMPLOYEE' | 'SUPER_ADMIN',
    canAccessContentTasks: false,
  });

  const { data: usersData, isLoading: loadingUsers } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
  });

  const { data: auditData, isLoading: loadingAudit } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiFetch<{ items: AuditLogItem[]; total: number }>('/api/audit-logs?limit=100'),
    enabled: tab === 'audit',
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      showToast('Team member added');
      setModalOpen(false);
      setForm({
        name: '',
        email: '',
        password: '',
        designation: '',
        role: 'EMPLOYEE',
        canAccessContentTasks: false,
      });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => showToast('Failed to add employee', 'error', err.message),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiFetch(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      showToast('Employee permissions updated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Team Management & Audit Logs</h1>
          <p className="text-sm text-[#718078]">
            Manage employee accounts, role permissions, and inspect security audit history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E3E8E5] bg-white p-1">
            <button
              onClick={() => setTab('team')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'team' ? 'bg-[#0B3D2E] text-white' : 'text-[#718078]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Team
            </button>
            <button
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'audit' ? 'bg-[#0B3D2E] text-white' : 'text-[#718078]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit Logs
            </button>
          </div>
          {tab === 'team' && (
            <button onClick={() => setModalOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      {tab === 'team' ? (
        loadingUsers ? (
          <TableSkeleton rows={4} />
        ) : (
          <>
            {/* Mobile Team Cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {(usersData?.users ?? []).map((u) => (
                <div key={u.id} className="card-surface p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#17231D]">{u.name}</p>
                      <p className="font-mono text-[#718078]">{u.email}</p>
                      <p className="mt-0.5 text-[#718078]">{u.designation}</p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        u.isActive !== false
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#E3E8E5] pt-3">
                    <label className="flex items-center gap-2 font-medium text-[#17231D]">
                      <input
                        type="checkbox"
                        checked={Boolean(u.canAccessContentTasks)}
                        onChange={(e) =>
                          toggleMutation.mutate({
                            id: u.id,
                            payload: { canAccessContentTasks: e.target.checked },
                          })
                        }
                      />
                      Content & Comms
                    </label>
                    {u.role !== 'SUPER_ADMIN' && (
                      <button
                        onClick={() =>
                          toggleMutation.mutate({
                            id: u.id,
                            payload: { isActive: u.isActive === false },
                          })
                        }
                        className="btn-secondary min-h-[30px] py-1 text-xs"
                      >
                        {u.isActive !== false ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="card-surface hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Designation</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Content & Comms</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8E5]">
                  {(usersData?.users ?? []).map((u) => (
                    <tr key={u.id} className="hover:bg-[#F7F8F7]">
                      <td className="px-4 py-3 font-semibold text-[#17231D]">{u.name}</td>
                      <td className="px-4 py-3 font-mono text-[#718078]">{u.email}</td>
                      <td className="px-4 py-3">{u.designation}</td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-[#0B3D2E]/10 px-2 py-0.5 text-[10px] font-bold text-[#0B3D2E]">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={Boolean(u.canAccessContentTasks)}
                          onChange={(e) =>
                            toggleMutation.mutate({
                              id: u.id,
                              payload: { canAccessContentTasks: e.target.checked },
                            })
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.isActive !== false
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {u.isActive !== false ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role !== 'SUPER_ADMIN' && (
                          <button
                            onClick={() =>
                              toggleMutation.mutate({
                                id: u.id,
                                payload: { isActive: u.isActive === false },
                              })
                            }
                            className="btn-secondary py-1 text-xs"
                          >
                            {u.isActive !== false ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : loadingAudit ? (
        <TableSkeleton rows={8} />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E3E8E5] bg-[#F7F8F7] text-[11px] font-bold uppercase text-[#718078]">
                <th className="px-4 py-3">Timestamp (IST)</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Reason / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8E5]">
              {(auditData?.items ?? []).map((log) => (
                <tr key={log.id} className="hover:bg-[#F7F8F7]">
                  <td className="px-4 py-2.5 text-[#718078]">
                    {formatIstDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[#17231D]">{log.actor_name}</td>
                  <td className="px-4 py-2.5">
                    <span className="rounded bg-[#0B3D2E]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0B3D2E]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#718078]">
                    {log.entity_type} #{log.entity_id}
                  </td>
                  <td className="px-4 py-2.5 text-[#17231D]">
                    {log.reason && <p className="font-semibold">{log.reason}</p>}
                    {log.details && (
                      <p className="font-mono text-[11px] text-[#718078]">
                        {JSON.stringify(log.details)}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231D]/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E3E8E5] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#17231D]">Add New Team Member</h3>
            <div className="mt-4 space-y-3">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full Name"
                className="input-field"
              />
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Work Email"
                className="input-field"
              />
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Temporary Password (min 8 chars)"
                className="input-field"
              />
              <input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Designation (e.g., Business Development)"
                className="input-field"
              />
              <label className="flex items-center gap-2 text-xs font-medium text-[#17231D]">
                <input
                  type="checkbox"
                  checked={form.canAccessContentTasks}
                  onChange={(e) =>
                    setForm({ ...form, canAccessContentTasks: e.target.checked })
                  }
                />
                Allow Content Creation & Client Communication workspace
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                disabled={createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
