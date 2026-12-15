import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  IndianRupee,
  PhoneCall,
  Sparkles,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SkeletonCard } from '../components/ui/CommonUi';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatInr, formatIstDateTime } from '../lib/format';
import type { AuthUser, DashboardData } from '../types/crm';

const DATE_PRESETS = [
  { value: 'all', label: 'All Time', short: 'All' },
  { value: 'today', label: 'Today', short: 'Today' },
  { value: 'last_7_days', label: 'Last 7 Days', short: '7D' },
  { value: 'last_30_days', label: 'Last 30 Days', short: '30D' },
  { value: 'this_month', label: 'This Month', short: 'Month' },
  { value: 'custom', label: 'Custom', short: 'Custom' },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E3E8E5',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#17231D',
  boxShadow: '0 4px 12px rgba(11, 61, 46, 0.08)',
};

export function DashboardPage() {
  const { user, meta } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [datePreset, setDatePreset] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [source, setSource] = useState('');
  const [stageSlug, setStageSlug] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
    enabled: isAdmin,
  });

  const queryParams = new URLSearchParams({ datePreset });
  if (datePreset === 'custom') {
    if (fromDate) queryParams.set('fromDate', fromDate);
    if (toDate) queryParams.set('toDate', toDate);
  }
  if (employeeId) queryParams.set('employeeId', employeeId);
  if (source) queryParams.set('source', source);
  if (stageSlug) queryParams.set('stageSlug', stageSlug);

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', datePreset, fromDate, toDate, employeeId, source, stageSlug],
    queryFn: () => apiFetch<DashboardData>(`/api/analytics/dashboard?${queryParams.toString()}`),
  });

  const summary = data?.summary;
  const charts = data?.charts;

  const wonLostPie = charts
    ? [
        { name: 'Won', value: charts.wonVsLost.wonCount || 0, color: '#145C43' },
        { name: 'Lost', value: charts.wonVsLost.lostCount || 0, color: '#DC2626' },
        { name: 'Open Pipeline', value: charts.wonVsLost.openCount || 0, color: '#C9A86A' },
      ]
    : [];

  const activeExtraFilters = [employeeId, source, stageSlug].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header + Date Pills */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B3D2E]/8 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
            {isAdmin ? 'Executive Overview' : 'Personal Workspace'}
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#17231D] sm:text-3xl">
            {isAdmin ? 'Founder Command Dashboard' : `Welcome back, ${user?.name}`}
          </h1>
          <p className="mt-1 text-sm text-[#718078]">
            {isAdmin
              ? 'Real-time visibility across lead generation, outreach, sales pipeline, and won revenue.'
              : 'Track your assigned leads, daily outreach, and upcoming follow-ups.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#E3E8E5] bg-white p-1 shadow-sm">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => setDatePreset(p.value)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  datePreset === p.value
                    ? 'bg-[#0B3D2E] text-white'
                    : 'text-[#718078] hover:bg-[#F7F8F7] hover:text-[#17231D]'
                }`}
              >
                <span className="hidden sm:inline">{p.label}</span>
                <span className="sm:hidden">{p.short}</span>
              </button>
            ))}
          </div>

          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className={`btn-secondary py-1.5 text-xs ${
              activeExtraFilters > 0 ? 'border-[#145C43] bg-[#0B3D2E]/5 text-[#0B3D2E]' : ''
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters{activeExtraFilters > 0 ? ` (${activeExtraFilters})` : ''}
          </button>
        </div>
      </div>

      {/* Expandable / Custom Filters */}
      {(filtersOpen || datePreset === 'custom') && (
        <div className="card-surface grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {datePreset === 'custom' && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#718078]">
                  From Date (IST)
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#718078]">
                  To Date (IST)
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="input-field"
                />
              </div>
            </>
          )}

          {isAdmin && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#718078]">
                Employee
              </label>
              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="input-field"
              >
                <option value="">All Employees</option>
                {(usersData?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#718078]">
              Lead Source
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="input-field"
            >
              <option value="">All Sources</option>
              {(meta?.sources ?? []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#718078]">
              Pipeline Stage
            </label>
            <select
              value={stageSlug}
              onChange={(e) => setStageSlug(e.target.value)}
              className="input-field"
            >
              <option value="">All Stages</option>
              {(meta?.stages ?? []).map((st) => (
                <option key={st.slug} value={st.slug}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* KPI Section: 4 Hero Cards + 10 Secondary Metric Tiles */}
      {isLoading || !summary ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <HeroKpiCard
              label="Total Active Leads"
              value={summary.totalLeads}
              sublabel={`${summary.leadsAddedToday} added today • ${summary.leadsThisMonth} this month`}
              icon={Users}
              tone="emerald"
            />
            <HeroKpiCard
              label="Active Pipeline Value"
              value={formatInr(summary.totalPipelineValue)}
              sublabel={`${summary.proposalsSent} proposals sent • ${summary.meetingsScheduled} meetings`}
              icon={IndianRupee}
              tone="gold"
            />
            <HeroKpiCard
              label="Revenue From Won Deals"
              value={formatInr(summary.revenueFromWonDeals)}
              sublabel={`${summary.dealsWon} won • ${summary.dealsLost} lost`}
              icon={CheckCircle2}
              tone="success"
            />
            <HeroKpiCard
              label="Overdue Follow-ups"
              value={summary.overdueFollowUps}
              sublabel={`${summary.pendingFollowUps} total pending follow-ups`}
              icon={AlertCircle}
              tone={summary.overdueFollowUps > 0 ? 'danger' : 'neutral'}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:grid-cols-5 xl:grid-cols-10">
            <MiniKpi label="Today" value={summary.leadsAddedToday} icon={Sparkles} />
            <MiniKpi label="This Week" value={summary.leadsThisWeek} icon={TrendingUp} />
            <MiniKpi label="This Month" value={summary.leadsThisMonth} icon={Activity} />
            <MiniKpi label="Contacted" value={summary.contactedLeads} icon={PhoneCall} />
            <MiniKpi label="Interested" value={summary.interestedLeads} icon={Sparkles} />
            <MiniKpi label="Meetings" value={summary.meetingsScheduled} icon={CalendarCheck} />
            <MiniKpi label="Proposals" value={summary.proposalsSent} icon={FileText} />
            <MiniKpi label="Won Deals" value={summary.dealsWon} icon={CheckCircle2} />
            <MiniKpi label="Lost Deals" value={summary.dealsLost} icon={XCircle} />
            <MiniKpi label="Pending F/U" value={summary.pendingFollowUps} icon={Clock} />
          </div>
        </div>
      )}

      {/* Charts Grid */}
      {charts && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ChartCard title="Leads Generated per Employee" subtitle="Credited by Created By">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={charts.leadsPerEmployee}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#17231D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718078' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="leadsGenerated"
                  name="Leads Generated"
                  fill="#0B3D2E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Daily Lead Generation Trend" subtitle="IST daily volume">
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={charts.dailyLeads}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#718078' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718078' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Leads Added"
                  stroke="#145C43"
                  fill="#145C43"
                  fillOpacity={0.16}
                  strokeWidth={2.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Lead Conversion Funnel" subtitle="Active leads across 8 pipeline stages">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart data={charts.funnel} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#718078' }} />
                <YAxis
                  type="category"
                  dataKey="stage"
                  width={115}
                  tick={{ fontSize: 11, fill: '#17231D' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Leads" radius={[0, 6, 6, 0]}>
                  {charts.funnel.map((entry) => (
                    <Cell key={entry.slug} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Calls & Outreach by Employee" subtitle="Activities across channels">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart data={charts.outreachByEmployee}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#17231D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718078' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="calls" name="Calls" fill="#0B3D2E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="whatsapp" name="WhatsApp" fill="#145C43" radius={[4, 4, 0, 0]} />
                <Bar dataKey="emails" name="Emails" fill="#C9A86A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="meetings" name="Meetings" fill="#64748B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Lead Source Performance" subtitle="Total leads vs Won deals">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={charts.sourcePerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" vertical={false} />
                <XAxis dataKey="source" tick={{ fontSize: 10, fill: '#17231D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#718078' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="totalLeads" name="Total Leads" fill="#0B3D2E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="wonLeads" name="Won Deals" fill="#C9A86A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Monthly Won Revenue (₹)" subtitle="Closed-won deal value by month">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={charts.monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E5" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#17231D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#718078' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => formatInr(v)} />
                <Bar dataKey="revenue" name="Revenue (₹)" fill="#145C43" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Won vs Lost Deals" subtitle="Outcome distribution across deals">
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={wonLostPie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {wonLostPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-3">
                <div className="rounded-xl border border-[#145C43]/25 bg-[#0B3D2E]/[0.03] p-3.5">
                  <p className="text-xs font-semibold text-[#718078]">Won Deals Value</p>
                  <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#145C43]">
                    {formatInr(charts.wonVsLost.wonValue)} ({charts.wonVsLost.wonCount})
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
                  <p className="text-xs font-semibold text-[#718078]">Lost Deals Value</p>
                  <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-red-600">
                    {formatInr(charts.wonVsLost.lostValue)} ({charts.wonVsLost.lostCount})
                  </p>
                </div>
              </div>
            </div>
          </ChartCard>

          <div className="card-surface p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#17231D]">Live Outreach & Activity Log</h3>
                <p className="text-xs text-[#718078]">
                  Latest calls, WhatsApp messages, and stage transitions
                </p>
              </div>
              <Link to="/leads" className="text-xs font-semibold text-[#145C43] hover:underline">
                View leads →
              </Link>
            </div>
            <div className="max-h-[235px] space-y-2.5 overflow-y-auto pr-1">
              {(data?.recentActivities ?? []).map((act) => (
                <Link
                  key={act.id}
                  to={`/leads/${act.lead_id}`}
                  className="block rounded-xl border border-[#E3E8E5] p-3 transition-colors hover:border-[#145C43] hover:bg-[#F7F8F7]/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#0B3D2E]">
                      {act.lead_code} • {act.business_name}
                    </span>
                    <span className="shrink-0 rounded-md bg-[#F7F8F7] px-2 py-0.5 text-[10px] font-bold text-[#17231D]">
                      {act.activity_type}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-[#718078]">{act.description}</p>
                  <p className="mt-1 text-[10px] text-[#718078]">
                    By <span className="font-semibold text-[#17231D]">{act.actor_name}</span> •{' '}
                    {formatIstDateTime(act.created_at)}
                  </p>
                </Link>
              ))}
              {(data?.recentActivities ?? []).length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E3E8E5] py-10 text-center">
                  <p className="text-xs font-semibold text-[#17231D]">No activity logged yet</p>
                  <p className="mt-1 text-xs text-[#718078]">
                    Add or import leads to see live outreach updates here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HeroKpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'emerald' | 'gold' | 'success' | 'danger' | 'neutral';
}) {
  const borderAccent = {
    emerald: 'border-t-[#0B3D2E]',
    gold: 'border-t-[#C9A86A]',
    success: 'border-t-[#145C43]',
    danger: 'border-t-red-600',
    neutral: 'border-t-[#E3E8E5]',
  }[tone];

  const iconBg = {
    emerald: 'bg-[#0B3D2E]/10 text-[#0B3D2E]',
    gold: 'bg-[#C9A86A]/20 text-[#9c7834]',
    success: 'bg-emerald-100 text-[#145C43]',
    danger: 'bg-red-100 text-red-600',
    neutral: 'bg-[#F7F8F7] text-[#718078]',
  }[tone];

  return (
    <div className={`card-surface border-t-4 p-4 sm:p-5 ${borderAccent}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#718078]">{label}</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#17231D] sm:text-3xl">
            {value}
          </p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-2.5 text-xs text-[#718078]">{sublabel}</p>
    </div>
  );
}

function MiniKpi({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="card-surface p-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-[#718078]">
          {label}
        </span>
        <Icon className="h-3.5 w-3.5 text-[#145C43]" />
      </div>
      <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-[#17231D]">{value}</p>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card-surface p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#17231D]">{title}</h3>
        <p className="text-xs text-[#718078]">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
