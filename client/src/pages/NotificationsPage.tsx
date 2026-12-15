import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Megaphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, TableSkeleton } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import { formatIstDateTime } from '../lib/format';
import type { NotificationItem } from '../types/crm';

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      showToast('All notifications marked as read');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const announceMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sentCount: number }>('/api/notifications/announcements', {
        method: 'POST',
        body: JSON.stringify({ title, message }),
      }),
    onSuccess: (res) => {
      showToast(`Announcement sent to ${res.sentCount} team members`);
      setTitle('');
      setMessage('');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => showToast('Failed to send announcement', 'error', err.message),
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#17231D]">Notifications</h1>
          <p className="text-sm text-[#718078]">
            Lead alerts, assignments, overdue follow-ups, deal closures, and team announcements.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <button
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending}
            className="btn-secondary"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="card-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#17231D]">
            <Megaphone className="h-4 w-4 text-[#C9A86A]" />
            Broadcast Admin Announcement
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              announceMutation.mutate();
            }}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement title..."
              className="input-field"
            />
            <input
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Message to Atharv, Ayaan, and Ashwini..."
              className="input-field sm:col-span-2"
            />
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={announceMutation.isPending || title.length < 3 || message.length < 5}
                className="btn-primary"
              >
                {announceMutation.isPending ? 'Sending...' : 'Send Announcement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isLoading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You are all caught up."
        />
      ) : (
        <div className="card-surface divide-y divide-[#E3E8E5]">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                n.is_read ? 'bg-white' : 'bg-[#0B3D2E]/[0.04]'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#0B3D2E]/10 px-2 py-0.5 text-[10px] font-bold text-[#0B3D2E]">
                    {n.type.replace(/_/g, ' ')}
                  </span>
                  <h3 className="text-sm font-bold text-[#17231D]">{n.title}</h3>
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#145C43]" />}
                </div>
                <p className="mt-1 text-xs text-[#718078]">{n.message}</p>
                <p className="mt-1 text-[11px] text-[#718078]">
                  {formatIstDateTime(n.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {n.lead_id && (
                  <Link to={`/leads/${n.lead_id}`} className="btn-secondary py-1 text-xs">
                    Open {n.lead_code ?? 'Lead'}
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    onClick={() => markReadMutation.mutate(n.id)}
                    className="btn-secondary py-1 text-xs"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
