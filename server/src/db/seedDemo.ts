import { Firestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'url';
import { AuthVerifier, getFirebaseAuth, getFirestoreDb } from '../config/firebase.js';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { formatLeadCode, normalizeEmail, normalizePhone } from '../utils/normalize.js';
import { seedCoreData } from './seedCore.js';

function daysAgoIso(days: number, hourOffset = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

export async function seedDemoData(db: Firestore, auth: AuthVerifier): Promise<void> {
  const existing = await db.collection('leads').limit(1).get();
  if (!existing.empty) return;

  const users = await seedCoreData(db, auth);
  const nameMap = new Map<string, string>([
    [users.rohanId, 'Rohan Shukla'],
    [users.atharvId, 'Atharv'],
    [users.ayaanId, 'Ayaan'],
    [users.ashwiniId, 'Ashwini Soni'],
  ]);
  const stageMap = new Map<string, (typeof PIPELINE_STAGES)[number]>(
    PIPELINE_STAGES.map((s) => [s.slug, s])
  );

  interface DemoLeadSeed {
    businessName: string;
    contactPerson: string;
    phone: string;
    email: string | null;
    websiteUrl: string | null;
    category: string;
    location: string;
    source: string;
    service: string;
    budget: number;
    stageSlug: string;
    lostReason?: string;
    wonDaysAgo?: number;
    createdBy: string;
    assignedTo: string;
    closedBy?: string;
    createdDaysAgo: number;
    notes: string;
    activities: Array<{
      type: string;
      desc: string;
      actor: string;
      daysAgo: number;
      prevStage?: string;
      newStage?: string;
    }>;
    followUp?: {
      dueHoursOffset: number;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
      notes: string;
      status: 'PENDING' | 'COMPLETED';
    };
  }

  const demoLeads: DemoLeadSeed[] = [
    {
      businessName: 'Vardhman Jewels & Gold',
      contactPerson: 'Rajesh Vardhman',
      phone: '+91 98260 11234',
      email: 'rajesh@vardhmanjewels.in',
      websiteUrl: 'https://vardhmanjewels.in',
      category: 'Jewelry & Luxury Retail',
      location: 'Indore, MP',
      source: 'Google Maps',
      service: 'E-commerce Website',
      budget: 145000,
      stageSlug: 'won',
      wonDaysAgo: 2,
      createdBy: users.atharvId,
      assignedTo: users.rohanId,
      closedBy: users.rohanId,
      createdDaysAgo: 18,
      notes: 'Looking for custom luxury catalog + razorpay + gold rate sync.',
      activities: [
        { type: 'Phone Call', desc: 'Introductory cold call — owner wants online catalog.', actor: users.atharvId, daysAgo: 18, prevStage: 'new', newStage: 'contacted' },
        { type: 'WhatsApp Message', desc: 'Shared Techlifa E-commerce portfolio PDF.', actor: users.atharvId, daysAgo: 15, prevStage: 'contacted', newStage: 'interested' },
        { type: 'Meeting', desc: 'Discovery Zoom call with Rohan Shukla & client.', actor: users.rohanId, daysAgo: 11, prevStage: 'interested', newStage: 'meeting_scheduled' },
        { type: 'Proposal Sent', desc: 'Sent ₹1,45,000 proposal with 6-week delivery.', actor: users.rohanId, daysAgo: 8, prevStage: 'meeting_scheduled', newStage: 'proposal_sent' },
        { type: 'Status Change', desc: 'Advance 50% received; kickoff scheduled.', actor: users.rohanId, daysAgo: 2, prevStage: 'proposal_sent', newStage: 'won' },
      ],
    },
    {
      businessName: 'Apex Ortho & Spine Clinic',
      contactPerson: 'Dr. Meenakshi Iyer',
      phone: '+91 98930 44512',
      email: 'appointments@apexortho.co.in',
      websiteUrl: null,
      category: 'Healthcare Clinic',
      location: 'Bhopal, MP',
      source: 'LinkedIn',
      service: 'Business Website',
      budget: 65000,
      stageSlug: 'proposal_sent',
      createdBy: users.ayaanId,
      assignedTo: users.ayaanId,
      createdDaysAgo: 9,
      notes: 'Needs appointment booking portal + doctor profiles + WhatsApp widget.',
      activities: [
        { type: 'Phone Call', desc: 'Spoke with clinic manager; Dr. Iyer reviewed portfolio.', actor: users.ayaanId, daysAgo: 8, prevStage: 'new', newStage: 'contacted' },
        { type: 'Meeting', desc: 'Reviewed site structure and booking flow.', actor: users.ayaanId, daysAgo: 5, prevStage: 'contacted', newStage: 'meeting_scheduled' },
        { type: 'Proposal Sent', desc: 'Emailed formal quote for ₹65,000.', actor: users.ayaanId, daysAgo: 3, prevStage: 'meeting_scheduled', newStage: 'proposal_sent' },
      ],
      followUp: { dueHoursOffset: 3, priority: 'HIGH', notes: 'Confirm proposal approval with Dr. Meenakshi.', status: 'PENDING' },
    },
    {
      businessName: 'Kesar Organics Mart',
      contactPerson: 'Harshvardhan Patel',
      phone: '+91 97520 88219',
      email: 'harsh@kesarorganics.com',
      websiteUrl: 'https://kesarorganics.com',
      category: 'Organic Grocery & D2C',
      location: 'Ahmedabad, GJ',
      source: 'Instagram',
      service: 'Mobile Application',
      budget: 240000,
      stageSlug: 'negotiation',
      createdBy: users.atharvId,
      assignedTo: users.rohanId,
      createdDaysAgo: 14,
      notes: 'Needs iOS + Android delivery app with subscription milk/veggies.',
      activities: [
        { type: 'WhatsApp Message', desc: 'Replied to Instagram DM inquiry.', actor: users.atharvId, daysAgo: 14, prevStage: 'new', newStage: 'contacted' },
        { type: 'Phone Call', desc: 'Qualified ₹2.4L budget for React Native app.', actor: users.atharvId, daysAgo: 12, prevStage: 'contacted', newStage: 'interested' },
        { type: 'Proposal Sent', desc: 'Shared milestone architecture & timeline.', actor: users.rohanId, daysAgo: 6, prevStage: 'interested', newStage: 'proposal_sent' },
        { type: 'Phone Call', desc: 'Negotiating AMC pricing for 12 months.', actor: users.rohanId, daysAgo: 1, prevStage: 'proposal_sent', newStage: 'negotiation' },
      ],
      followUp: { dueHoursOffset: -18, priority: 'URGENT', notes: 'Send revised AMC addendum & close deal.', status: 'PENDING' },
    },
    {
      businessName: 'BluePeak Logistics Pvt Ltd',
      contactPerson: 'Sandeep Kulkarni',
      phone: '+91 98112 77301',
      email: 'skulkarni@bluepeaklogistics.in',
      websiteUrl: 'https://bluepeaklogistics.in',
      category: 'Logistics & Fleet',
      location: 'Pune, MH',
      source: 'Cold Calling',
      service: 'Web Application',
      budget: 185000,
      stageSlug: 'meeting_scheduled',
      createdBy: users.atharvId,
      assignedTo: users.atharvId,
      createdDaysAgo: 4,
      notes: 'Wants shipment tracking portal + client invoice dashboard.',
      activities: [
        { type: 'Phone Call', desc: 'Cold call went well; current portal is outdated.', actor: users.atharvId, daysAgo: 4, prevStage: 'new', newStage: 'contacted' },
        { type: 'Email', desc: 'Sent case study of fleet SaaS dashboard.', actor: users.atharvId, daysAgo: 2, prevStage: 'contacted', newStage: 'meeting_scheduled' },
      ],
      followUp: { dueHoursOffset: 24, priority: 'HIGH', notes: 'Demo Techlifa logistics dashboard prototype.', status: 'PENDING' },
    },
    {
      businessName: 'Narmada Agro Exports',
      contactPerson: 'Vikram Singh Chouhan',
      phone: '+91 99261 55410',
      email: 'exports@narmadaagro.com',
      websiteUrl: null,
      category: 'Agriculture & Exports',
      location: 'Ujjain, MP',
      source: 'Referral',
      service: 'Business Website',
      budget: 55000,
      stageSlug: 'won',
      wonDaysAgo: 10,
      createdBy: users.ayaanId,
      assignedTo: users.ayaanId,
      closedBy: users.ayaanId,
      createdDaysAgo: 24,
      notes: 'Export catalog website with inquiry CRM webhook.',
      activities: [
        { type: 'Phone Call', desc: 'Referred by existing client; eager to start.', actor: users.ayaanId, daysAgo: 24, prevStage: 'new', newStage: 'interested' },
        { type: 'Proposal Sent', desc: 'Sent ₹55,000 proposal.', actor: users.ayaanId, daysAgo: 17, prevStage: 'interested', newStage: 'proposal_sent' },
        { type: 'Status Change', desc: 'Signed contract and paid deposit.', actor: users.ayaanId, daysAgo: 10, prevStage: 'proposal_sent', newStage: 'won' },
      ],
    },
    {
      businessName: 'UrbanCraft Interiors',
      contactPerson: 'Neha Malhotra',
      phone: '+91 98180 66231',
      email: 'neha@urbancraftstudio.in',
      websiteUrl: 'https://urbancraftstudio.in',
      category: 'Architecture & Interiors',
      location: 'Gurugram, HR',
      source: 'Website',
      service: 'Website Redesign',
      budget: 80000,
      stageSlug: 'interested',
      createdBy: users.ashwiniId,
      assignedTo: users.ashwiniId,
      createdDaysAgo: 3,
      notes: 'Wants modern portfolio + interactive 3D project gallery.',
      activities: [
        { type: 'Email', desc: 'Responded to website contact form with intro.', actor: users.ashwiniId, daysAgo: 3, prevStage: 'new', newStage: 'contacted' },
        { type: 'WhatsApp Message', desc: 'Client shared 3 reference sites she likes.', actor: users.ashwiniId, daysAgo: 1, prevStage: 'contacted', newStage: 'interested' },
      ],
      followUp: { dueHoursOffset: 5, priority: 'MEDIUM', notes: 'Share wireframe moodboard & copywriting plan.', status: 'PENDING' },
    },
    {
      businessName: 'Shreeji Fitness Hub',
      contactPerson: 'Manish Tiwari',
      phone: '+91 93012 90876',
      email: 'manish@shreejifitness.in',
      websiteUrl: null,
      category: 'Fitness & Wellness',
      location: 'Jaipur, RJ',
      source: 'Facebook',
      service: 'Business Website',
      budget: 35000,
      stageSlug: 'lost',
      lostReason: 'Budget constraints — opted for a local freelancer at ₹15k.',
      createdBy: users.ayaanId,
      assignedTo: users.ayaanId,
      closedBy: users.ayaanId,
      createdDaysAgo: 20,
      notes: 'Gym membership inquiry site.',
      activities: [
        { type: 'Phone Call', desc: 'Discussed gym landing page requirements.', actor: users.ayaanId, daysAgo: 19, prevStage: 'new', newStage: 'contacted' },
        { type: 'Proposal Sent', desc: 'Quoted ₹35,000.', actor: users.ayaanId, daysAgo: 16, prevStage: 'contacted', newStage: 'proposal_sent' },
        { type: 'Status Change', desc: 'Client declined due to lower budget.', actor: users.ayaanId, daysAgo: 11, prevStage: 'proposal_sent', newStage: 'lost' },
      ],
    },
    {
      businessName: 'TechNova Coaching Institute',
      contactPerson: 'Prof. Arvind Joshi',
      phone: '+91 94250 31902',
      email: 'arvind@technovacoaching.in',
      websiteUrl: 'https://technovacoaching.in',
      category: 'EdTech & Coaching',
      location: 'Indore, MP',
      source: 'Google Maps',
      service: 'Web Application',
      budget: 160000,
      stageSlug: 'contacted',
      createdBy: users.atharvId,
      assignedTo: users.atharvId,
      createdDaysAgo: 1,
      notes: 'Needs online test series + student attendance portal.',
      activities: [
        { type: 'Phone Call', desc: 'Spoke for 8 mins; asked for demo tomorrow.', actor: users.atharvId, daysAgo: 1, prevStage: 'new', newStage: 'contacted' },
      ],
      followUp: { dueHoursOffset: -4, priority: 'HIGH', notes: 'Follow up with LMS demo link.', status: 'PENDING' },
    },
    {
      businessName: 'BrewHouse Roasters',
      contactPerson: 'Kabir Sethi',
      phone: '+91 98710 54098',
      email: 'kabir@brewhouseroasters.com',
      websiteUrl: null,
      category: 'F&B / Specialty Coffee',
      location: 'Mumbai, MH',
      source: 'Instagram',
      service: 'E-commerce Website',
      budget: 110000,
      stageSlug: 'new',
      createdBy: users.ayaanId,
      assignedTo: users.ayaanId,
      createdDaysAgo: 0,
      notes: 'Fresh lead added today from Instagram outreach campaign.',
      activities: [],
      followUp: { dueHoursOffset: 2, priority: 'MEDIUM', notes: 'First discovery call with Kabir.', status: 'PENDING' },
    },
    {
      businessName: 'MediCare Diagnostics Lab',
      contactPerson: 'Dr. Ritu Deshmukh',
      phone: '+91 98220 71455',
      email: 'ritu@medicarediagnostics.in',
      websiteUrl: 'https://medicarediagnostics.in',
      category: 'Healthcare Diagnostics',
      location: 'Nagpur, MH',
      source: 'Cold Calling',
      service: 'Maintenance',
      budget: 48000,
      stageSlug: 'new',
      createdBy: users.atharvId,
      assignedTo: users.atharvId,
      createdDaysAgo: 0,
      notes: 'Looking for annual website maintenance + SEO landing pages.',
      activities: [],
      followUp: { dueHoursOffset: 6, priority: 'LOW', notes: 'Send annual maintenance SLA sheet.', status: 'PENDING' },
    },
    {
      businessName: 'Saffron Heritage Hotel',
      contactPerson: 'Devendra Rathore',
      phone: '+91 98290 61209',
      email: 'gm@saffronheritage.com',
      websiteUrl: 'https://saffronheritage.com',
      category: 'Hospitality & Resorts',
      location: 'Udaipur, RJ',
      source: 'Referral',
      service: 'Website Redesign',
      budget: 120000,
      stageSlug: 'won',
      wonDaysAgo: 35,
      createdBy: users.rohanId,
      assignedTo: users.rohanId,
      closedBy: users.rohanId,
      createdDaysAgo: 48,
      notes: 'Direct room booking engine integration.',
      activities: [
        { type: 'Meeting', desc: 'Initial consultation with GM.', actor: users.rohanId, daysAgo: 46, prevStage: 'new', newStage: 'meeting_scheduled' },
        { type: 'Status Change', desc: 'Project won & delivered.', actor: users.rohanId, daysAgo: 35, prevStage: 'meeting_scheduled', newStage: 'won' },
      ],
    },
  ];

  const createdLeadDocs: Array<{ id: string; code: string; name: string }> = [];

  for (let i = 0; i < demoLeads.length; i++) {
    const item = demoLeads[i];
    const seq = i + 1;
    const leadCode = formatLeadCode(seq);
    const stage = stageMap.get(item.stageSlug)!;
    const newStage = stageMap.get('new')!;
    const createdAt = daysAgoIso(item.createdDaysAgo, 9);
    const wonAt = item.wonDaysAgo !== undefined ? daysAgoIso(item.wonDaysAgo, 16) : null;
    const lastContactAt =
      item.activities.length > 0
        ? daysAgoIso(item.activities[item.activities.length - 1].daysAgo, 14)
        : null;
    const nextFollowUpAt = item.followUp ? hoursFromNowIso(item.followUp.dueHoursOffset) : null;

    const leadRef = db.collection('leads').doc();
    const leadId = leadRef.id;
    createdLeadDocs.push({ id: leadId, code: leadCode, name: item.businessName });

    await leadRef.set({
      id: leadId,
      lead_seq: seq,
      lead_code: leadCode,
      business_name: item.businessName,
      contact_person: item.contactPerson,
      phone: item.phone,
      normalized_phone: normalizePhone(item.phone),
      email: item.email,
      normalized_email: normalizeEmail(item.email),
      website_url: item.websiteUrl,
      business_category: item.category,
      business_location: item.location,
      lead_source: item.source,
      service_required: item.service,
      estimated_budget: item.budget,
      stage_slug: stage.slug,
      stage_name: stage.name,
      stage_color: stage.colorHex,
      is_won: stage.isWon ? 1 : 0,
      is_lost: stage.isLost ? 1 : 0,
      lost_reason: item.lostReason ?? null,
      won_at: wonAt,
      created_by: item.createdBy,
      created_by_name: nameMap.get(item.createdBy) ?? '',
      assigned_to: item.assignedTo,
      assigned_to_name: nameMap.get(item.assignedTo) ?? '',
      initial_notes: item.notes,
      last_contact_at: lastContactAt,
      next_follow_up_at: nextFollowUpAt,
      is_archived: 0,
      archived_at: null,
      archived_by: null,
      duplicate_override_reason: null,
      is_demo: 1,
      created_at: createdAt,
      updated_at: lastContactAt ?? createdAt,
    });

    // Initial activity
    const initActRef = db.collection('lead_activities').doc();
    await initActRef.set({
      id: initActRef.id,
      lead_id: leadId,
      activity_type: 'Note',
      description: `Lead created in CRM (${item.source} — ${item.service}).`,
      created_by: item.createdBy,
      created_by_name: nameMap.get(item.createdBy) ?? '',
      previous_stage_slug: null,
      previous_stage_name: null,
      new_stage_slug: newStage.slug,
      new_stage_name: newStage.name,
      next_follow_up_at: nextFollowUpAt,
      created_at: createdAt,
    });

    for (const act of item.activities) {
      const actRef = db.collection('lead_activities').doc();
      const prevSt = act.prevStage ? stageMap.get(act.prevStage) : undefined;
      const nextSt = act.newStage ? stageMap.get(act.newStage) : undefined;
      await actRef.set({
        id: actRef.id,
        lead_id: leadId,
        activity_type: act.type,
        description: act.desc,
        created_by: act.actor,
        created_by_name: nameMap.get(act.actor) ?? '',
        previous_stage_slug: prevSt?.slug ?? null,
        previous_stage_name: prevSt?.name ?? null,
        new_stage_slug: nextSt?.slug ?? null,
        new_stage_name: nextSt?.name ?? null,
        next_follow_up_at: null,
        created_at: daysAgoIso(act.daysAgo, 14),
      });
    }

    if (item.followUp && nextFollowUpAt) {
      const fuRef = db.collection('follow_ups').doc();
      await fuRef.set({
        id: fuRef.id,
        lead_id: leadId,
        lead_code: leadCode,
        business_name: item.businessName,
        contact_person: item.contactPerson,
        phone: item.phone,
        stage_name: stage.name,
        stage_color: stage.colorHex,
        assigned_to: item.assignedTo,
        assigned_to_name: nameMap.get(item.assignedTo) ?? '',
        created_by: item.createdBy,
        created_by_name: nameMap.get(item.createdBy) ?? '',
        due_at: nextFollowUpAt,
        priority: item.followUp.priority,
        notes: item.followUp.notes,
        status: item.followUp.status,
        completed_at: null,
        completion_activity_id: null,
        created_at: createdAt,
        updated_at: createdAt,
      });
    }

    const dealStatus =
      item.stageSlug === 'won' ? 'WON' : item.stageSlug === 'lost' ? 'LOST' : 'OPEN';
    const closedAt =
      dealStatus === 'WON'
        ? wonAt
        : dealStatus === 'LOST'
          ? daysAgoIso(item.activities[item.activities.length - 1]?.daysAgo ?? 5, 16)
          : null;

    await db
      .collection('deals')
      .doc(leadId)
      .set({
        id: leadId,
        lead_id: leadId,
        title: `${item.businessName} — ${item.service}`,
        deal_value: item.budget,
        stage_slug: stage.slug,
        closed_by: item.closedBy ?? null,
        closed_by_name: item.closedBy ? nameMap.get(item.closedBy) ?? null : null,
        status: dealStatus,
        lost_reason: item.lostReason ?? null,
        closed_at: closedAt,
        created_at: createdAt,
        updated_at: closedAt ?? createdAt,
      });
  }

  await db.collection('counters').doc('leads').set({ seq: demoLeads.length });

  // Tasks for Ashwini Soni
  const tasks = [
    {
      title: 'Draft proposal deck & copy for Vardhman Jewels',
      description: 'Prepare luxury brand messaging and onboarding welcome kit for Rajesh Vardhman.',
      category: 'CLIENT_COMMUNICATION',
      lead: createdLeadDocs[0],
      dueHours: 18,
      priority: 'HIGH',
      status: 'IN_PROGRESS',
    },
    {
      title: 'Create LinkedIn case study carousel for Narmada Agro',
      description: 'Highlight export catalog design & inquiry growth metrics.',
      category: 'CONTENT_CREATION',
      lead: createdLeadDocs[4],
      dueHours: 48,
      priority: 'MEDIUM',
      status: 'TODO',
    },
    {
      title: 'Send website wireframe moodboard to UrbanCraft Interiors',
      description: 'Follow up with Neha Malhotra via email + WhatsApp with 3 curated layouts.',
      category: 'CLIENT_COMMUNICATION',
      lead: createdLeadDocs[5],
      dueHours: 5,
      priority: 'HIGH',
      status: 'TODO',
    },
  ];

  for (const t of tasks) {
    const ref = db.collection('employee_tasks').doc();
    await ref.set({
      id: ref.id,
      title: t.title,
      description: t.description,
      category: t.category,
      assigned_to: users.ashwiniId,
      assigned_to_name: 'Ashwini Soni',
      created_by: users.rohanId,
      created_by_name: 'Rohan Shukla',
      lead_id: t.lead.id,
      lead_code: t.lead.code,
      business_name: t.lead.name,
      due_at: hoursFromNowIso(t.dueHours),
      priority: t.priority,
      status: t.status,
      completed_at: null,
      created_at: daysAgoIso(0, 9),
      updated_at: daysAgoIso(0, 9),
    });
  }

  // Notifications
  const notifications = [
    {
      user_id: users.rohanId,
      type: 'NEW_LEAD',
      title: 'New Lead Added: BrewHouse Roasters',
      message: `Ayaan added ${createdLeadDocs[8].code} (BrewHouse Roasters — E-commerce Website).`,
      lead_id: createdLeadDocs[8].id,
      lead_code: createdLeadDocs[8].code,
      created_by: users.ayaanId,
      created_by_name: 'Ayaan',
    },
    {
      user_id: users.rohanId,
      type: 'FOLLOWUP_OVERDUE',
      title: 'Overdue Follow-up: Kesar Organics Mart',
      message: 'High-value ₹2,40,000 negotiation follow-up is overdue.',
      lead_id: createdLeadDocs[2].id,
      lead_code: createdLeadDocs[2].code,
      created_by: users.rohanId,
      created_by_name: 'Rohan Shukla',
    },
    ...[users.atharvId, users.ayaanId, users.ashwiniId].map((uid) => ({
      user_id: uid,
      type: 'ADMIN_ANNOUNCEMENT',
      title: 'Weekly Cold Calling Sprint',
      message: 'Focus on Healthcare & Logistics leads this week. Log every call immediately.',
      lead_id: null,
      lead_code: null,
      created_by: users.rohanId,
      created_by_name: 'Rohan Shukla',
    })),
  ];

  for (const n of notifications) {
    await db.collection('notifications').add({
      ...n,
      is_read: false,
      created_at: daysAgoIso(0, 10),
    });
  }
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  const db = getFirestoreDb();
  const auth = getFirebaseAuth();
  seedDemoData(db, auth)
    .then(() => {
      console.log('Firestore demo CRM data seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Demo seed failed:', err);
      process.exit(1);
    });
}
