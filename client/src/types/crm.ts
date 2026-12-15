export type UserRole = 'SUPER_ADMIN' | 'EMPLOYEE';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  canAccessContentTasks: boolean;
  isActive?: boolean;
  created_at?: string;
}

export interface PipelineStage {
  id: number;
  slug: string;
  name: string;
  sort_order: number;
  is_won: number;
  is_lost: number;
  color_hex: string;
}

export interface LeadMeta {
  stages: PipelineStage[];
  sources: string[];
  services: string[];
  activityTypes: string[];
  priorities: Array<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>;
}

export interface Lead {
  id: string;
  lead_code: string;
  business_name: string;
  contact_person: string | null;
  phone: string;
  email: string | null;
  website_url: string | null;
  business_category: string | null;
  business_location: string | null;
  lead_source: string;
  service_required: string;
  estimated_budget: number;
  stage_slug: string;
  stage_name: string;
  stage_color: string;
  is_won: number;
  is_lost: number;
  lost_reason: string | null;
  won_at: string | null;
  created_by: string;
  created_by_name: string;
  assigned_to: string;
  assigned_to_name: string;
  initial_notes: string | null;
  last_contact_at: string | null;
  next_follow_up_at: string | null;
  is_archived: number;
  archived_at: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

export interface LeadActivity {
  id: string;
  lead_id: string;
  activity_type: string;
  description: string;
  created_by: string;
  created_by_name: string;
  created_by_designation?: string;
  previous_stage_name: string | null;
  new_stage_name: string | null;
  next_follow_up_at: string | null;
  created_at: string;
}

export interface FollowUpItem {
  id: string;
  lead_id: string;
  lead_code: string;
  business_name: string;
  contact_person: string | null;
  phone: string;
  stage_name: string;
  stage_color: string;
  assigned_to: string;
  assigned_to_name: string;
  created_by: string;
  created_by_name: string;
  due_at: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  notes: string | null;
  status: 'PENDING' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED';
  completed_at: string | null;
  completion_activity_id: string | null;
  is_overdue?: boolean;
  created_at: string;
}

export interface DealRecord {
  id: string;
  lead_id: string;
  title: string;
  deal_value: number;
  stage_slug: string;
  closed_by: string | null;
  closed_by_name?: string | null;
  status: 'OPEN' | 'WON' | 'LOST';
  lost_reason: string | null;
  closed_at: string | null;
}

export interface LeadDetailResponse {
  lead: Lead;
  activities: LeadActivity[];
  followUps: FollowUpItem[];
  deal: DealRecord | null;
}

export interface DashboardData {
  summary: {
    totalLeads: number;
    leadsAddedToday: number;
    leadsThisWeek: number;
    leadsThisMonth: number;
    contactedLeads: number;
    interestedLeads: number;
    meetingsScheduled: number;
    proposalsSent: number;
    dealsWon: number;
    dealsLost: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
    totalPipelineValue: number;
    revenueFromWonDeals: number;
  };
  charts: {
    leadsPerEmployee: Array<{ userId: string; name: string; designation: string; leadsGenerated: number; wonValue: number }>;
    dailyLeads: Array<{ date: string; count: number }>;
    funnel: Array<{ slug: string; stage: string; color: string; sort_order: number; count: number; value: number }>;
    outreachByEmployee: Array<{ userId: string; name: string; calls: number; whatsapp: number; emails: number; meetings: number }>;
    sourcePerformance: Array<{ source: string; totalLeads: number; wonLeads: number; wonValue: number }>;
    monthlyRevenue: Array<{ month: string; revenue: number; dealsWon: number }>;
    wonVsLost: { wonCount: number; lostCount: number; openCount: number; wonValue: number; lostValue: number };
  };
  recentActivities: Array<{
    id: string;
    lead_id: string;
    lead_code: string;
    business_name: string;
    activity_type: string;
    description: string;
    actor_name: string;
    created_at: string;
  }>;
}

export interface EmployeePerformanceItem {
  user: { id: string; name: string; email: string; designation: string; role: string };
  leadsGeneratedBy: { totalLeadsAdded: number };
  leadsAssignedTo: { leadsAssigned: number; leadsContacted: number; pendingFollowUps: number };
  dealsClosedBy: { dealsWon: number; dealsLost: number; totalWonDealValue: number; conversionRate: number };
  activities: {
    callsMade: number;
    whatsappLogged: number;
    emailsSent: number;
    followUpsCompleted: number;
    meetingsBooked: number;
    proposalsSent: number;
  };
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  lead_id: string | null;
  lead_code: string | null;
  is_read: boolean;
  created_by_name: string | null;
  created_at: string;
}

export interface EmployeeTask {
  id: string;
  title: string;
  description: string | null;
  category: 'CONTENT_CREATION' | 'CLIENT_COMMUNICATION' | 'FOLLOW_UP' | 'GENERAL';
  assigned_to: string;
  assigned_to_name: string;
  created_by: string;
  created_by_name: string;
  lead_id: string | null;
  lead_code: string | null;
  business_name: string | null;
  due_at: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  completed_at: string | null;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown> | null;
  reason: string | null;
  ip_address: string | null;
  created_at: string;
}
