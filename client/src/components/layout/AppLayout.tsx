import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  CalendarClock,
  CheckSquare,
  FileSpreadsheet,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatIstDateTime } from '../../lib/format';
import type { NotificationItem } from '../../types/crm';
import { NewLeadModal } from '../leads/NewLeadModal';

function getInitials(name?: string): string {
  if (!name) return 'TL';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    refetchInterval: 30000,
  });

  const isAdmin = user?.role === 'SUPER_ADMIN';
  const unreadCount = notifData?.unreadCount ?? 0;

  const navItems = [
    { to: '/', label: isAdmin ? 'Founder Dashboard' : 'My Dashboard', icon: LayoutDashboard, end: true },
    { to: '/leads', label: 'Leads', icon: Users },
    { to: '/pipeline', label: 'Sales Pipeline', icon: Kanban },
    { to: '/follow-ups', label: 'Follow-ups', icon: CalendarClock },
    { to: '/performance', label: 'Team Performance', icon: BarChart3 },
    {
      to: '/tasks',
      label: user?.canAccessContentTasks ? 'Content & Comms' : 'My Tasks',
      icon: CheckSquare,
    },
    ...(isAdmin
      ? [{ to: '/reports', label: 'Reports & Exports', icon: FileSpreadsheet }]
      : []),
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    ...(isAdmin
      ? [{ to: '/admin', label: 'Team & Audit Logs', icon: ShieldCheck }]
      : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    navigate(q ? `/leads?search=${encodeURIComponent(q)}` : '/leads');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B3D2E] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#C9A86A] to-[#b08d4d] font-bold text-[#0B3D2E] shadow-sm">
            TL
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-white">TECHLIFA</p>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#C9A86A]">
              Sales CRM
            </p>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="p-4">
        <button
          onClick={() => {
            setNewLeadOpen(true);
            setMobileOpen(false);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A86A] px-4 py-2.5 text-sm font-bold text-[#0B3D2E] shadow-sm transition-colors hover:bg-[#d6b77d]"
        >
          <Plus className="h-4 w-4" />
          ADD NEW LEAD
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#145C43] text-white shadow-sm ring-1 ring-white/15'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.badge ? (
                <span className="rounded-full bg-[#C9A86A] px-2 py-0.5 text-[11px] font-bold text-[#0B3D2E]">
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center justify-between gap-2.5 rounded-xl bg-white/5 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C9A86A]/20 text-xs font-bold text-[#C9A86A]">
              {getInitials(user?.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-white/65">{user?.designation}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8F7]">
      {/* Desktop Fixed Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[82vw] shrink-0 shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#17231D]/55 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E3E8E5] bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#E3E8E5] p-2 text-[#17231D] hover:bg-[#F7F8F7] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link to="/" className="flex items-center gap-2 lg:hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B3D2E] text-xs font-bold text-[#C9A86A]">
                TL
              </span>
              <span className="text-sm font-bold text-[#17231D]">Techlifa</span>
            </Link>

            <form
              onSubmit={handleQuickSearch}
              className="relative hidden max-w-sm flex-1 md:block"
            >
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#718078]" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Quick search lead ID, phone, or business..."
                className="input-field bg-[#F7F8F7] pl-9 py-1.5 text-xs"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full border border-[#E3E8E5] bg-[#F7F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#718078] xl:inline-block">
              IST • Asia/Kolkata
            </span>

            <button
              onClick={() => setNewLeadOpen(true)}
              className="btn-primary min-h-[36px] px-3 py-1.5 text-xs sm:px-3.5"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add New Lead</span>
              <span className="sm:hidden">Add Lead</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3E8E5] bg-white text-[#17231D] hover:bg-[#F7F8F7]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-[calc(100vw-2rem)] max-w-xs rounded-xl border border-[#E3E8E5] bg-white shadow-xl sm:w-80">
                    <div className="flex items-center justify-between border-b border-[#E3E8E5] px-4 py-2.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-[#17231D]">
                        Notifications
                      </span>
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs font-semibold text-[#145C43] hover:underline"
                      >
                        View all
                      </Link>
                    </div>
                    <div className="max-h-80 divide-y divide-[#E3E8E5] overflow-y-auto">
                      {(notifData?.items ?? []).slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-2.5 text-xs ${n.is_read ? 'bg-white' : 'bg-[#0B3D2E]/5'}`}
                        >
                          <p className="font-semibold text-[#17231D]">{n.title}</p>
                          <p className="mt-0.5 text-[#718078]">{n.message}</p>
                          <p className="mt-1 text-[10px] text-[#718078]">
                            {formatIstDateTime(n.created_at)}
                          </p>
                        </div>
                      ))}
                      {(notifData?.items ?? []).length === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-[#718078]">
                          No notifications yet.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden items-center gap-2 rounded-lg border border-[#E3E8E5] bg-[#F7F8F7] px-2.5 py-1 md:flex">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0B3D2E] text-[10px] font-bold text-[#C9A86A]">
                {getInitials(user?.name)}
              </div>
              <span className="text-xs font-semibold text-[#17231D]">{user?.name}</span>
              <span className="rounded bg-[#0B3D2E]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0B3D2E]">
                {user?.role === 'SUPER_ADMIN' ? 'ADMIN' : 'STAFF'}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 pb-24 sm:p-6 lg:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-[#E3E8E5] bg-white/95 px-1 py-1.5 backdrop-blur lg:hidden">
        <MobileBottomTab to="/" icon={LayoutDashboard} label="Home" end />
        <MobileBottomTab to="/leads" icon={Users} label="Leads" />
        <button
          onClick={() => setNewLeadOpen(true)}
          className="flex h-10 w-12 flex-col items-center justify-center rounded-xl bg-[#0B3D2E] text-[#C9A86A] shadow-sm"
          aria-label="Add New Lead"
        >
          <Plus className="h-5 w-5" />
        </button>
        <MobileBottomTab to="/pipeline" icon={Kanban} label="Pipeline" />
        <MobileBottomTab to="/follow-ups" icon={CalendarClock} label="Follow-ups" />
      </nav>

      <NewLeadModal open={newLeadOpen} onClose={() => setNewLeadOpen(false)} />
    </div>
  );
}

function MobileBottomTab({
  to,
  icon: Icon,
  label,
  end = false,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-semibold ${
          isActive ? 'text-[#0B3D2E]' : 'text-[#718078]'
        }`
      }
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </NavLink>
  );
}
