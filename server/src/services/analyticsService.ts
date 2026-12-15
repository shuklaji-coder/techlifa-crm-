import { Firestore } from 'firebase-admin/firestore';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { AuthUser } from '../middleware/auth.js';
import { getIstDateBoundsUtc, nowUtcIso } from '../utils/normalize.js';

export interface DashboardFilters {
  datePreset?: string;
  fromDate?: string;
  toDate?: string;
  employeeId?: string;
  source?: string;
  stageSlug?: string;
}

function toIstDateKey(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function toIstMonthKey(iso: string): string {
  return toIstDateKey(iso).slice(0, 7);
}

export async function getFounderDashboard(
  db: Firestore,
  actor: AuthUser,
  filters: DashboardFilters
) {
  const isAdmin = actor.role === 'SUPER_ADMIN';
  const effectiveEmployeeId = isAdmin ? filters.employeeId : actor.id;

  const { fromIso, toIso } = getIstDateBoundsUtc(
    filters.datePreset ?? 'all',
    filters.fromDate,
    filters.toDate
  );

  const todayBounds = getIstDateBoundsUtc('today');
  const weekBounds = getIstDateBoundsUtc('last_7_days');
  const monthBounds = getIstDateBoundsUtc('this_month');
  const nowIso = nowUtcIso();

  const [leadsSnap, usersSnap, activitiesSnap, followUpsSnap, dealsSnap] = await Promise.all([
    db.collection('leads').where('is_archived', '==', 0).get(),
    db.collection('users').where('is_active', '==', true).get(),
    db.collection('lead_activities').get(),
    db.collection('follow_ups').where('status', '==', 'PENDING').get(),
    db.collection('deals').get(),
  ]);

  const allActiveLeads = leadsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;

  const activeLeadIds = new Set(allActiveLeads.map((l) => String(l.id)));

  const users = usersSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
    .filter((u) => isAdmin || u.id === actor.id) as Array<Record<string, unknown>>;

  const filteredLeads = allActiveLeads.filter((l) => {
    if (effectiveEmployeeId && l.assigned_to !== effectiveEmployeeId) return false;
    if (filters.source && l.lead_source !== filters.source) return false;
    if (filters.stageSlug && l.stage_slug !== filters.stageSlug) return false;
    if (fromIso && String(l.created_at) < fromIso) return false;
    if (toIso && String(l.created_at) > toIso) return false;
    return true;
  });

  const pendingFollowUpsList = followUpsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>)
    .filter((f) => {
      if (!activeLeadIds.has(String(f.lead_id))) return false;
      if (effectiveEmployeeId && f.assigned_to !== effectiveEmployeeId) return false;
      return true;
    });

  const overdueFollowUps = pendingFollowUpsList.filter(
    (f) => String(f.due_at) < nowIso
  ).length;

  const sumBudget = (list: Array<Record<string, unknown>>) =>
    list.reduce((acc, l) => acc + Number(l.estimated_budget ?? 0), 0);

  const summary = {
    totalLeads: filteredLeads.length,
    leadsAddedToday: filteredLeads.filter(
      (l) =>
        String(l.created_at) >= todayBounds.fromIso! &&
        String(l.created_at) <= todayBounds.toIso!
    ).length,
    leadsThisWeek: filteredLeads.filter(
      (l) => String(l.created_at) >= weekBounds.fromIso!
    ).length,
    leadsThisMonth: filteredLeads.filter(
      (l) => String(l.created_at) >= monthBounds.fromIso!
    ).length,
    contactedLeads: filteredLeads.filter((l) => l.stage_slug === 'contacted').length,
    interestedLeads: filteredLeads.filter((l) => l.stage_slug === 'interested').length,
    meetingsScheduled: filteredLeads.filter((l) => l.stage_slug === 'meeting_scheduled').length,
    proposalsSent: filteredLeads.filter((l) => l.stage_slug === 'proposal_sent').length,
    dealsWon: filteredLeads.filter((l) => Boolean(l.is_won)).length,
    dealsLost: filteredLeads.filter((l) => Boolean(l.is_lost)).length,
    pendingFollowUps: pendingFollowUpsList.length,
    overdueFollowUps,
    totalPipelineValue: sumBudget(
      filteredLeads.filter((l) => !l.is_won && !l.is_lost)
    ),
    revenueFromWonDeals: sumBudget(filteredLeads.filter((l) => Boolean(l.is_won))),
  };

  // Chart 1: Leads generated per employee (created_by)
  const leadsForGeneratorChart = allActiveLeads.filter((l) => {
    if (filters.source && l.lead_source !== filters.source) return false;
    if (fromIso && String(l.created_at) < fromIso) return false;
    if (toIso && String(l.created_at) > toIso) return false;
    return true;
  });

  const leadsPerEmployee = users
    .map((u) => {
      const gen = leadsForGeneratorChart.filter((l) => l.created_by === u.id);
      return {
        userId: u.id,
        name: u.name,
        designation: u.designation,
        leadsGenerated: gen.length,
        wonValue: sumBudget(gen.filter((l) => Boolean(l.is_won))),
      };
    })
    .sort((a, b) => b.leadsGenerated - a.leadsGenerated);

  // Chart 2: Daily lead generation
  const dailyMap = new Map<string, number>();
  for (const l of filteredLeads) {
    const day = toIstDateKey(String(l.created_at));
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
  }
  const dailyLeads = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, count]) => ({ date, count }));

  // Chart 3: Funnel (respects employee, source, date filters — ignores stageSlug so all 8 stages show)
  const funnelLeads = allActiveLeads.filter((l) => {
    if (effectiveEmployeeId && l.assigned_to !== effectiveEmployeeId) return false;
    if (filters.source && l.lead_source !== filters.source) return false;
    if (fromIso && String(l.created_at) < fromIso) return false;
    if (toIso && String(l.created_at) > toIso) return false;
    return true;
  });

  const funnel = PIPELINE_STAGES.map((st) => {
    const matched = funnelLeads.filter((l) => l.stage_slug === st.slug);
    return {
      slug: st.slug,
      stage: st.name,
      color: st.colorHex,
      sort_order: st.sortOrder,
      count: matched.length,
      value: sumBudget(matched),
    };
  });

  // Chart 4: Calls and outreach by employee
  const allActivities = activitiesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;

  const filteredActivities = allActivities.filter((a) => {
    if (fromIso && String(a.created_at) < fromIso) return false;
    if (toIso && String(a.created_at) > toIso) return false;
    return true;
  });

  const outreachByEmployee = users
    .map((u) => {
      const ua = filteredActivities.filter((a) => a.created_by === u.id);
      return {
        userId: u.id,
        name: u.name,
        calls: ua.filter((a) => a.activity_type === 'Phone Call').length,
        whatsapp: ua.filter((a) => a.activity_type === 'WhatsApp Message').length,
        emails: ua.filter((a) => a.activity_type === 'Email').length,
        meetings: ua.filter((a) => a.activity_type === 'Meeting').length,
      };
    })
    .sort(
      (a, b) =>
        b.calls + b.whatsapp + b.emails + b.meetings - (a.calls + a.whatsapp + a.emails + a.meetings)
    );

  // Chart 5: Lead source performance
  const sourceMap = new Map<
    string,
    { source: string; totalLeads: number; wonLeads: number; wonValue: number }
  >();
  for (const l of filteredLeads) {
    const src = String(l.lead_source);
    const cur = sourceMap.get(src) ?? { source: src, totalLeads: 0, wonLeads: 0, wonValue: 0 };
    cur.totalLeads += 1;
    if (l.is_won) {
      cur.wonLeads += 1;
      cur.wonValue += Number(l.estimated_budget ?? 0);
    }
    sourceMap.set(src, cur);
  }
  const sourcePerformance = Array.from(sourceMap.values()).sort(
    (a, b) => b.totalLeads - a.totalLeads
  );

  // Chart 6 & 7: Monthly revenue & Won vs Lost deals
  const activeDeals = dealsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>)
    .filter((d) => activeLeadIds.has(String(d.lead_id)));

  const monthMap = new Map<string, { month: string; revenue: number; dealsWon: number }>();
  for (const d of activeDeals) {
    if (d.status !== 'WON') continue;
    if (effectiveEmployeeId && d.closed_by !== effectiveEmployeeId) continue;
    const month = toIstMonthKey(String(d.closed_at ?? d.updated_at));
    const cur = monthMap.get(month) ?? { month, revenue: 0, dealsWon: 0 };
    cur.revenue += Number(d.deal_value ?? 0);
    cur.dealsWon += 1;
    monthMap.set(month, cur);
  }
  const monthlyRevenue = Array.from(monthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const filteredLeadIds = new Set(filteredLeads.map((l) => String(l.id)));
  const scopedDeals = activeDeals.filter((d) => filteredLeadIds.has(String(d.lead_id)));
  const wonDeals = scopedDeals.filter((d) => d.status === 'WON');
  const lostDeals = scopedDeals.filter((d) => d.status === 'LOST');
  const openDeals = scopedDeals.filter((d) => d.status === 'OPEN');

  const wonVsLost = {
    wonCount: wonDeals.length,
    lostCount: lostDeals.length,
    openCount: openDeals.length,
    wonValue: wonDeals.reduce((a, d) => a + Number(d.deal_value ?? 0), 0),
    lostValue: lostDeals.reduce((a, d) => a + Number(d.deal_value ?? 0), 0),
  };

  // Recent team activity feed
  const leadById = new Map(allActiveLeads.map((l) => [String(l.id), l]));
  const recentActivities = allActivities
    .filter((a) => {
      const lead = leadById.get(String(a.lead_id));
      if (!lead) return false;
      if (!isAdmin && lead.assigned_to !== actor.id) return false;
      return true;
    })
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 12)
    .map((a) => {
      const lead = leadById.get(String(a.lead_id))!;
      return {
        id: a.id,
        lead_id: a.lead_id,
        lead_code: lead.lead_code,
        business_name: lead.business_name,
        activity_type: a.activity_type,
        description: a.description,
        actor_name: a.created_by_name,
        created_at: a.created_at,
      };
    });

  return {
    summary,
    charts: {
      leadsPerEmployee,
      dailyLeads,
      funnel,
      outreachByEmployee,
      sourcePerformance,
      monthlyRevenue,
      wonVsLost,
    },
    recentActivities,
  };
}

export async function getTeamPerformance(
  db: Firestore,
  actor: AuthUser,
  filters: { datePreset?: string; fromDate?: string; toDate?: string }
) {
  const isAdmin = actor.role === 'SUPER_ADMIN';
  const { fromIso, toIso } = getIstDateBoundsUtc(
    filters.datePreset ?? 'all',
    filters.fromDate,
    filters.toDate
  );

  const [usersSnap, leadsSnap, activitiesSnap, followUpsSnap, dealsSnap] = await Promise.all([
    db.collection('users').where('is_active', '==', true).get(),
    db.collection('leads').where('is_archived', '==', 0).get(),
    db.collection('lead_activities').get(),
    db.collection('follow_ups').get(),
    db.collection('deals').get(),
  ]);

  const users = usersSnap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as {
        name: string;
        email: string;
        designation: string;
        role: string;
        is_active: boolean;
      }),
    }))
    .filter((u) => isAdmin || u.id === actor.id)
    .sort((a, b) => {
      const ra = a.role === 'SUPER_ADMIN' ? 0 : 1;
      const rb = b.role === 'SUPER_ADMIN' ? 0 : 1;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  const inRange = (iso: unknown) => {
    if (!iso) return false;
    const s = String(iso);
    if (fromIso && s < fromIso) return false;
    if (toIso && s > toIso) return false;
    return true;
  };

  const leads: Array<Record<string, unknown>> = leadsSnap.docs.map(
    (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>
  );
  const activeLeadIds = new Set(leads.map((l) => String(l.id)));
  const activities = activitiesSnap.docs.map((d) => d.data() as Record<string, unknown>);
  const followUps = followUpsSnap.docs
    .map((d) => d.data() as Record<string, unknown>)
    .filter((f) => activeLeadIds.has(String(f.lead_id)));
  const deals = dealsSnap.docs
    .map((d) => d.data() as Record<string, unknown>)
    .filter((d) => activeLeadIds.has(String(d.lead_id)));

  return users.map((u) => {
    const datedLeads = leads.filter((l) => (!fromIso && !toIso) || inRange(l.created_at));
    const totalLeadsAdded = datedLeads.filter((l) => l.created_by === u.id).length;

    const assignedLeads = datedLeads.filter((l) => l.assigned_to === u.id);
    const leadsContacted = assignedLeads.filter((l) => Boolean(l.last_contact_at)).length;

    const userActivities = activities.filter(
      (a) => a.created_by === u.id && ((!fromIso && !toIso) || inRange(a.created_at))
    );

    const followUpsCompleted = followUps.filter(
      (f) =>
        f.assigned_to === u.id &&
        f.status === 'COMPLETED' &&
        ((!fromIso && !toIso) || inRange(f.completed_at))
    ).length;

    const pendingFollowUps = followUps.filter(
      (f) => f.assigned_to === u.id && f.status === 'PENDING'
    ).length;

    const closedDeals = deals.filter(
      (d) =>
        d.closed_by === u.id &&
        (d.status === 'WON' || d.status === 'LOST') &&
        ((!fromIso && !toIso) || inRange(d.closed_at))
    );

    const wonDeals = closedDeals.filter((d) => d.status === 'WON');
    const lostDeals = closedDeals.filter((d) => d.status === 'LOST');
    const totalWonDealValue = wonDeals.reduce((acc, d) => acc + Number(d.deal_value ?? 0), 0);

    const denom = Math.max(assignedLeads.length, wonDeals.length + lostDeals.length);
    const conversionRate =
      denom > 0 ? Number(((wonDeals.length / denom) * 100).toFixed(1)) : 0;

    return {
      user: u,
      leadsGeneratedBy: { totalLeadsAdded },
      leadsAssignedTo: {
        leadsAssigned: assignedLeads.length,
        leadsContacted,
        pendingFollowUps,
      },
      dealsClosedBy: {
        dealsWon: wonDeals.length,
        dealsLost: lostDeals.length,
        totalWonDealValue,
        conversionRate,
      },
      activities: {
        callsMade: userActivities.filter((a) => a.activity_type === 'Phone Call').length,
        whatsappLogged: userActivities.filter((a) => a.activity_type === 'WhatsApp Message').length,
        emailsSent: userActivities.filter((a) => a.activity_type === 'Email').length,
        followUpsCompleted,
        meetingsBooked: userActivities.filter((a) => a.activity_type === 'Meeting').length,
        proposalsSent: userActivities.filter((a) => a.activity_type === 'Proposal Sent').length,
      },
    };
  });
}
