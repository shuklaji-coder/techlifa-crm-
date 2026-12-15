import ExcelJS from 'exceljs';
import { Firestore } from 'firebase-admin/firestore';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { AuthUser } from '../middleware/auth.js';
import { getIstDateBoundsUtc } from '../utils/normalize.js';
import { getTeamPerformance } from './analyticsService.js';

export type ReportType =
  | 'daily_leads'
  | 'weekly_leads'
  | 'monthly_leads'
  | 'employee_performance'
  | 'source_wise'
  | 'conversion'
  | 'lost_leads'
  | 'follow_ups'
  | 'revenue';

export interface ReportFilter {
  type: ReportType;
  datePreset?: string;
  fromDate?: string;
  toDate?: string;
  employeeId?: string;
}

function toIstDateStr(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function toIstDateTimeStr(iso: unknown): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(String(iso)));
}

function toIstWeekStr(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const diffDays = Math.floor((d.getTime() - startOfYear.getTime()) / 86400000);
  const week = String(Math.floor(diffDays / 7) + 1).padStart(2, '0');
  return `${d.getUTCFullYear()}-W${week}`;
}

export async function generateReportData(
  db: Firestore,
  actor: AuthUser,
  filter: ReportFilter
): Promise<{ title: string; columns: string[]; rows: Array<Record<string, unknown>> }> {
  const { fromIso, toIso } = getIstDateBoundsUtc(
    filter.datePreset ?? 'all',
    filter.fromDate,
    filter.toDate
  );

  const inRange = (iso: unknown) => {
    if (!fromIso && !toIso) return true;
    if (!iso) return false;
    const s = String(iso);
    if (fromIso && s < fromIso) return false;
    if (toIso && s > toIso) return false;
    return true;
  };

  if (filter.type === 'employee_performance') {
    const perf = await getTeamPerformance(db, actor, filter);
    const filtered = filter.employeeId
      ? perf.filter((p) => p.user.id === filter.employeeId)
      : perf;
    const rows = filtered.map((p) => ({
      Employee: p.user.name,
      Designation: p.user.designation,
      Leads_Generated: p.leadsGeneratedBy.totalLeadsAdded,
      Leads_Assigned: p.leadsAssignedTo.leadsAssigned,
      Leads_Contacted: p.leadsAssignedTo.leadsContacted,
      Calls_Made: p.activities.callsMade,
      WhatsApp_Sent: p.activities.whatsappLogged,
      Emails_Sent: p.activities.emailsSent,
      Meetings_Booked: p.activities.meetingsBooked,
      Proposals_Sent: p.activities.proposalsSent,
      FollowUps_Completed: p.activities.followUpsCompleted,
      Pending_FollowUps: p.leadsAssignedTo.pendingFollowUps,
      Deals_Won: p.dealsClosedBy.dealsWon,
      Deals_Lost: p.dealsClosedBy.dealsLost,
      Won_Value_INR: p.dealsClosedBy.totalWonDealValue,
      Conversion_Rate_Pct: p.dealsClosedBy.conversionRate,
    }));
    return {
      title: 'Employee Performance Report',
      columns: [
        'Employee',
        'Designation',
        'Leads_Generated',
        'Leads_Assigned',
        'Leads_Contacted',
        'Calls_Made',
        'WhatsApp_Sent',
        'Emails_Sent',
        'Meetings_Booked',
        'Proposals_Sent',
        'FollowUps_Completed',
        'Pending_FollowUps',
        'Deals_Won',
        'Deals_Lost',
        'Won_Value_INR',
        'Conversion_Rate_Pct',
      ],
      rows,
    };
  }

  const leadsSnap = await db.collection('leads').where('is_archived', '==', 0).get();
  const activeLeads = leadsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;
  const activeLeadMap = new Map(activeLeads.map((l) => [String(l.id), l]));

  const scopedLeads = activeLeads.filter((l) => {
    if (filter.employeeId && l.assigned_to !== filter.employeeId) return false;
    return inRange(l.created_at);
  });

  switch (filter.type) {
    case 'daily_leads': {
      const grouped = new Map<string, { Date_IST: string; Total_Leads: number; Won_Deals: number; Pipeline_Value_INR: number }>();
      for (const l of scopedLeads) {
        const key = toIstDateStr(String(l.created_at));
        const cur = grouped.get(key) ?? { Date_IST: key, Total_Leads: 0, Won_Deals: 0, Pipeline_Value_INR: 0 };
        cur.Total_Leads += 1;
        if (l.is_won) cur.Won_Deals += 1;
        cur.Pipeline_Value_INR += Number(l.estimated_budget ?? 0);
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.values()).sort((a, b) => b.Date_IST.localeCompare(a.Date_IST));
      return {
        title: 'Daily Lead Report',
        columns: ['Date_IST', 'Total_Leads', 'Won_Deals', 'Pipeline_Value_INR'],
        rows,
      };
    }

    case 'weekly_leads': {
      const grouped = new Map<string, { Week_IST: string; Total_Leads: number; Contacted: number; Won_Deals: number; Pipeline_Value_INR: number }>();
      for (const l of scopedLeads) {
        const key = toIstWeekStr(String(l.created_at));
        const cur = grouped.get(key) ?? { Week_IST: key, Total_Leads: 0, Contacted: 0, Won_Deals: 0, Pipeline_Value_INR: 0 };
        cur.Total_Leads += 1;
        if (l.last_contact_at) cur.Contacted += 1;
        if (l.is_won) cur.Won_Deals += 1;
        cur.Pipeline_Value_INR += Number(l.estimated_budget ?? 0);
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.values()).sort((a, b) => b.Week_IST.localeCompare(a.Week_IST));
      return {
        title: 'Weekly Lead Report',
        columns: ['Week_IST', 'Total_Leads', 'Contacted', 'Won_Deals', 'Pipeline_Value_INR'],
        rows,
      };
    }

    case 'monthly_leads': {
      const grouped = new Map<string, { Month_IST: string; Total_Leads: number; Won_Deals: number; Lost_Deals: number; Revenue_INR: number }>();
      for (const l of scopedLeads) {
        const key = toIstDateStr(String(l.created_at)).slice(0, 7);
        const cur = grouped.get(key) ?? { Month_IST: key, Total_Leads: 0, Won_Deals: 0, Lost_Deals: 0, Revenue_INR: 0 };
        cur.Total_Leads += 1;
        if (l.is_won) {
          cur.Won_Deals += 1;
          cur.Revenue_INR += Number(l.estimated_budget ?? 0);
        }
        if (l.is_lost) cur.Lost_Deals += 1;
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.values()).sort((a, b) => b.Month_IST.localeCompare(a.Month_IST));
      return {
        title: 'Monthly Lead Report',
        columns: ['Month_IST', 'Total_Leads', 'Won_Deals', 'Lost_Deals', 'Revenue_INR'],
        rows,
      };
    }

    case 'source_wise': {
      const grouped = new Map<string, { Lead_Source: string; Total_Leads: number; Won_Deals: number; Lost_Deals: number; Revenue_INR: number }>();
      for (const l of scopedLeads) {
        const key = String(l.lead_source);
        const cur = grouped.get(key) ?? { Lead_Source: key, Total_Leads: 0, Won_Deals: 0, Lost_Deals: 0, Revenue_INR: 0 };
        cur.Total_Leads += 1;
        if (l.is_won) {
          cur.Won_Deals += 1;
          cur.Revenue_INR += Number(l.estimated_budget ?? 0);
        }
        if (l.is_lost) cur.Lost_Deals += 1;
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.values()).sort((a, b) => b.Total_Leads - a.Total_Leads);
      return {
        title: 'Source-Wise Lead Report',
        columns: ['Lead_Source', 'Total_Leads', 'Won_Deals', 'Lost_Deals', 'Revenue_INR'],
        rows,
      };
    }

    case 'conversion': {
      const rows = PIPELINE_STAGES.map((st) => {
        const matched = scopedLeads.filter((l) => l.stage_slug === st.slug);
        return {
          Pipeline_Stage: st.name,
          Lead_Count: matched.length,
          Stage_Value_INR: matched.reduce((acc, l) => acc + Number(l.estimated_budget ?? 0), 0),
        };
      });
      return {
        title: 'Pipeline Conversion Report',
        columns: ['Pipeline_Stage', 'Lead_Count', 'Stage_Value_INR'],
        rows,
      };
    }

    case 'lost_leads': {
      const rows = scopedLeads
        .filter((l) => Boolean(l.is_lost))
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .map((l) => ({
          Lead_ID: l.lead_code,
          Business_Name: l.business_name,
          Source: l.lead_source,
          Assigned_To: l.assigned_to_name,
          Lost_Value_INR: l.estimated_budget,
          Lost_Reason: l.lost_reason ?? 'Not specified',
          Closed_At_IST: toIstDateTimeStr(l.updated_at),
        }));
      return {
        title: 'Lost Leads Report',
        columns: [
          'Lead_ID',
          'Business_Name',
          'Source',
          'Assigned_To',
          'Lost_Value_INR',
          'Lost_Reason',
          'Closed_At_IST',
        ],
        rows,
      };
    }

    case 'follow_ups': {
      const fuSnap = await db.collection('follow_ups').get();
      const rows = fuSnap.docs
        .map((d) => d.data() as Record<string, unknown>)
        .filter((f) => {
          if (!activeLeadMap.has(String(f.lead_id))) return false;
          if (filter.employeeId && f.assigned_to !== filter.employeeId) return false;
          return inRange(f.due_at);
        })
        .sort((a, b) => String(b.due_at).localeCompare(String(a.due_at)))
        .map((f) => ({
          Lead_ID: f.lead_code,
          Business_Name: f.business_name,
          Assigned_To: f.assigned_to_name,
          Priority: f.priority,
          Status: f.status,
          Due_At_IST: toIstDateTimeStr(f.due_at),
          Notes: f.notes ?? '',
        }));
      return {
        title: 'Follow-Up Report',
        columns: ['Lead_ID', 'Business_Name', 'Assigned_To', 'Priority', 'Status', 'Due_At_IST', 'Notes'],
        rows,
      };
    }

    case 'revenue': {
      const dealsSnap = await db.collection('deals').where('status', '==', 'WON').get();
      const rows = dealsSnap.docs
        .map((d) => d.data() as Record<string, unknown>)
        .filter((d) => {
          const lead = activeLeadMap.get(String(d.lead_id));
          if (!lead) return false;
          if (filter.employeeId && d.closed_by !== filter.employeeId) return false;
          return inRange(d.closed_at);
        })
        .sort((a, b) => String(b.closed_at).localeCompare(String(a.closed_at)))
        .map((d) => {
          const lead = activeLeadMap.get(String(d.lead_id))!;
          return {
            Lead_ID: lead.lead_code,
            Business_Name: lead.business_name,
            Service: lead.service_required,
            Source: lead.lead_source,
            Generated_By: lead.created_by_name,
            Closed_By: d.closed_by_name ?? '—',
            Revenue_INR: d.deal_value,
            Won_At_IST: toIstDateTimeStr(d.closed_at),
          };
        });
      return {
        title: 'Revenue Report',
        columns: [
          'Lead_ID',
          'Business_Name',
          'Service',
          'Source',
          'Generated_By',
          'Closed_By',
          'Revenue_INR',
          'Won_At_IST',
        ],
        rows,
      };
    }
  }
}

export function toCsvString(columns: string[], rows: Array<Record<string, unknown>>): string {
  const escape = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [columns.map(escape).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => escape(row[c])).join(','));
  }
  return lines.join('\r\n');
}

export async function toExcelBuffer(
  sheetName: string,
  columns: string[],
  rows: Array<Record<string, unknown>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Techlifa Technologies CRM';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((col) => ({
    header: col.replace(/_/g, ' '),
    key: col,
    width: Math.max(16, col.length + 4),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B3D2E' },
  };

  for (const row of rows) {
    sheet.addRow(row);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
