import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreDb } from '../config/firebase.js';
import {
  ACTIVITY_TYPES,
  FOLLOW_UP_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  SERVICES_REQUIRED,
} from '../constants/crm.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { addLeadActivity } from '../services/activityService.js';
import {
  archiveLead,
  assignLead,
  bulkAssignLeads,
  changeLeadStage,
  createLead,
  findDuplicateLeads,
  getLeadDetail,
  listLeads,
  restoreLead,
  updateLead,
} from '../services/leadService.js';
import { toCsvString, toExcelBuffer } from '../services/reportService.js';
import {
  generateImportTemplate,
  processBulkLeadImport,
} from '../services/importService.js';
import { asyncHandler } from '../utils/errors.js';

export const leadRouter = Router();

leadRouter.use(authenticate);

leadRouter.get('/meta', (_req, res) => {
  res.json({
    stages: PIPELINE_STAGES.map((s, i) => ({
      id: i + 1,
      slug: s.slug,
      name: s.name,
      sort_order: s.sortOrder,
      is_won: s.isWon ? 1 : 0,
      is_lost: s.isLost ? 1 : 0,
      color_hex: s.colorHex,
    })),
    sources: LEAD_SOURCES,
    services: SERVICES_REQUIRED,
    activityTypes: ACTIVITY_TYPES,
    priorities: FOLLOW_UP_PRIORITIES,
  });
});

leadRouter.get(
  '/check-duplicate',
  asyncHandler(async (req, res) => {
    const phone = typeof req.query.phone === 'string' ? req.query.phone : '';
    const email = typeof req.query.email === 'string' ? req.query.email : undefined;
    const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId : undefined;
    const matches = await findDuplicateLeads(getFirestoreDb(), phone, email, excludeId);
    res.json({ hasDuplicate: matches.length > 0, matches });
  })
);

leadRouter.get(
  '/export',
  asyncHandler(async (req, res) => {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const result = await listLeads(getFirestoreDb(), req.user!, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      stageSlug: typeof req.query.stageSlug === 'string' ? req.query.stageSlug : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      service: typeof req.query.service === 'string' ? req.query.service : undefined,
      assignedTo: typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined,
      createdBy: typeof req.query.createdBy === 'string' ? req.query.createdBy : undefined,
      datePreset: typeof req.query.datePreset === 'string' ? req.query.datePreset : undefined,
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      includeArchived: req.query.includeArchived === 'true',
      page: 1,
      pageSize: 5000,
    });

    const columns = [
      'Lead_ID',
      'Business_Name',
      'Contact_Person',
      'Phone',
      'Email',
      'Location',
      'Source',
      'Service',
      'Stage',
      'Estimated_Value_INR',
      'Created_By',
      'Assigned_To',
      'Last_Contact',
      'Next_Follow_Up',
      'Created_At',
    ];

    const rows = (result.items as Array<Record<string, unknown>>).map((l) => ({
      Lead_ID: l.lead_code,
      Business_Name: l.business_name,
      Contact_Person: l.contact_person ?? '',
      Phone: l.phone,
      Email: l.email ?? '',
      Location: l.business_location ?? '',
      Source: l.lead_source,
      Service: l.service_required,
      Stage: l.stage_name,
      Estimated_Value_INR: l.estimated_budget,
      Created_By: l.created_by_name,
      Assigned_To: l.assigned_to_name,
      Last_Contact: l.last_contact_at ?? '',
      Next_Follow_Up: l.next_follow_up_at ?? '',
      Created_At: l.created_at,
    }));

    if (format === 'xlsx') {
      const buf = await toExcelBuffer('Techlifa_Leads', columns, rows);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="techlifa-leads.xlsx"');
      res.send(buf);
      return;
    }

    const csv = toCsvString(columns, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="techlifa-leads.csv"');
    res.send(csv);
  })
);

leadRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await listLeads(getFirestoreDb(), req.user!, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      stageSlug: typeof req.query.stageSlug === 'string' ? req.query.stageSlug : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      service: typeof req.query.service === 'string' ? req.query.service : undefined,
      assignedTo: typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined,
      createdBy: typeof req.query.createdBy === 'string' ? req.query.createdBy : undefined,
      datePreset: typeof req.query.datePreset === 'string' ? req.query.datePreset : undefined,
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      includeArchived: req.query.includeArchived === 'true',
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : undefined,
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
    });
    res.json(data);
  })
);

const createLeadSchema = z.object({
  businessName: z.string().trim().min(2, 'Business Name is required'),
  contactPerson: z.string().trim().optional().nullable(),
  phone: z.string().trim().min(7, 'Valid phone number is required'),
  email: z.string().trim().email('Invalid email').optional().nullable().or(z.literal('')),
  websiteUrl: z.string().trim().optional().nullable(),
  businessCategory: z.string().trim().optional().nullable(),
  businessLocation: z.string().trim().optional().nullable(),
  leadSource: z.enum(LEAD_SOURCES),
  serviceRequired: z.enum(SERVICES_REQUIRED),
  estimatedBudget: z.coerce.number().min(0).default(0),
  assignedTo: z.string().trim().optional(),
  initialNotes: z.string().trim().optional().nullable(),
  nextFollowUpAt: z.string().optional().nullable(),
  overrideDuplicate: z.boolean().optional(),
  duplicateOverrideReason: z.string().trim().optional().nullable(),
});

leadRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createLeadSchema.parse(req.body);
    const detail = await createLead(
      getFirestoreDb(),
      req.user!,
      {
        ...parsed,
        email: parsed.email || null,
      },
      req.ip
    );
    res.status(201).json(detail);
  })
);

const bulkAssignSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1),
  assignedTo: z.string().min(1),
  reason: z.string().trim().optional(),
});

leadRouter.post(
  '/bulk-assign',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const parsed = bulkAssignSchema.parse(req.body);
    const result = await bulkAssignLeads(
      getFirestoreDb(),
      req.user!,
      parsed.leadIds,
      parsed.assignedTo,
      parsed.reason,
      req.ip
    );
    res.json(result);
  })
);

leadRouter.get(
  '/import/template',
  asyncHandler(async (req, res) => {
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const tpl = await generateImportTemplate(format);
    res.setHeader('Content-Type', tpl.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${tpl.filename}"`);
    res.send(tpl.body);
  })
);

const importSchema = z.object({
  fileName: z.string().min(1, 'File name is required'),
  fileBase64: z.string().min(1, 'File content is required'),
  dryRun: z.boolean().default(true),
  columnMapping: z
    .record(z.union([z.number().int().min(0), z.null()]))
    .optional(),
  includeExtraColumnsAsNotes: z.boolean().optional(),
  overrideDuplicates: z.boolean().optional(),
  duplicateOverrideReason: z.string().trim().optional().nullable(),
});

leadRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    const parsed = importSchema.parse(req.body);
    const result = await processBulkLeadImport(getFirestoreDb(), req.user!, parsed, req.ip);
    res.status(parsed.dryRun ? 200 : 201).json(result);
  })
);

leadRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const detail = await getLeadDetail(getFirestoreDb(), req.user!, String(req.params.id));
    res.json(detail);
  })
);

const updateLeadSchema = z.object({
  businessName: z.string().trim().min(2).optional(),
  contactPerson: z.string().trim().optional().nullable(),
  phone: z.string().trim().min(7).optional().or(z.literal('')),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  websiteUrl: z.string().trim().optional().nullable(),
  businessCategory: z.string().trim().optional().nullable(),
  businessLocation: z.string().trim().optional().nullable(),
  leadSource: z.enum(LEAD_SOURCES).optional(),
  serviceRequired: z.enum(SERVICES_REQUIRED).optional(),
  estimatedBudget: z.coerce.number().min(0).optional(),
  initialNotes: z.string().trim().optional().nullable(),
  nextFollowUpAt: z.string().optional().nullable(),
  assignedTo: z.string().min(1).optional(),
});

leadRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const parsed = updateLeadSchema.parse(req.body);
    const detail = await updateLead(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      {
        ...parsed,
        email: parsed.email === '' ? null : parsed.email,
      },
      req.ip
    );
    res.json(detail);
  })
);

const stageChangeSchema = z.object({
  stageSlug: z.string().min(1),
  lostReason: z.string().trim().optional().nullable(),
  dealValue: z.coerce.number().min(0).optional(),
  note: z.string().trim().optional().nullable(),
});

leadRouter.patch(
  '/:id/stage',
  asyncHandler(async (req, res) => {
    const parsed = stageChangeSchema.parse(req.body);
    const detail = await changeLeadStage(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed,
      req.ip
    );
    res.json(detail);
  })
);

const assignSchema = z.object({
  assignedTo: z.string().min(1),
  reason: z.string().trim().optional(),
});

leadRouter.post(
  '/:id/assign',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const parsed = assignSchema.parse(req.body);
    const detail = await assignLead(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed.assignedTo,
      parsed.reason,
      req.ip
    );
    res.json(detail);
  })
);

leadRouter.post(
  '/:id/archive',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = await archiveLead(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      reason,
      req.ip
    );
    res.json(result);
  })
);

leadRouter.post(
  '/:id/restore',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const detail = await restoreLead(getFirestoreDb(), req.user!, String(req.params.id), req.ip);
    res.json(detail);
  })
);

const addActivitySchema = z.object({
  activityType: z.enum(ACTIVITY_TYPES),
  description: z.string().trim().min(2, 'Activity description is required'),
  newStageSlug: z.string().optional(),
  lostReason: z.string().trim().optional(),
  dealValue: z.coerce.number().min(0).optional(),
  nextFollowUpAt: z.string().optional().nullable(),
  followUpPriority: z.enum(FOLLOW_UP_PRIORITIES).optional(),
  followUpNotes: z.string().trim().optional(),
});

leadRouter.post(
  '/:id/activities',
  asyncHandler(async (req, res) => {
    const parsed = addActivitySchema.parse(req.body);
    const detail = await addLeadActivity(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed,
      req.ip
    );
    res.status(201).json(detail);
  })
);
