import ExcelJS from 'exceljs';
import { Firestore } from 'firebase-admin/firestore';
import { LEAD_SOURCES, PIPELINE_STAGES, SERVICES_REQUIRED } from '../constants/crm.js';
import { AuthUser } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import {
  formatLeadCode,
  normalizeEmail,
  normalizePhone,
  nowUtcIso,
} from '../utils/normalize.js';
import { writeAuditLog } from './auditService.js';
import { notifySuperAdmins } from './notificationService.js';

export interface ParsedImportRow {
  rowNumber: number;
  businessName: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  websiteUrl: string | null;
  businessCategory: string | null;
  businessLocation: string | null;
  leadSource: string;
  serviceRequired: string;
  estimatedBudget: number;
  assignedToInput: string | null;
  initialNotes: string | null;
  nextFollowUpAt: string | null;
}

export interface ImportRowEvaluation {
  rowNumber: number;
  businessName: string;
  phone: string;
  email: string | null;
  leadSource: string;
  serviceRequired: string;
  estimatedBudget: number;
  assignedToName: string;
  status: 'VALID' | 'DUPLICATE' | 'ERROR';
  message: string;
}

const HEADER_ALIASES: Record<string, keyof ParsedImportRow> = {
  'business name': 'businessName',
  business: 'businessName',
  'company name': 'businessName',
  company: 'businessName',
  'contact person': 'contactPerson',
  contact: 'contactPerson',
  name: 'contactPerson',
  'phone number': 'phone',
  phone: 'phone',
  mobile: 'phone',
  'whatsapp': 'phone',
  email: 'email',
  'email address': 'email',
  'website url': 'websiteUrl',
  website: 'websiteUrl',
  'business category': 'businessCategory',
  category: 'businessCategory',
  industry: 'businessCategory',
  'business location': 'businessLocation',
  location: 'businessLocation',
  city: 'businessLocation',
  'lead source': 'leadSource',
  source: 'leadSource',
  'service required': 'serviceRequired',
  service: 'serviceRequired',
  'estimated budget': 'estimatedBudget',
  budget: 'estimatedBudget',
  'deal value': 'estimatedBudget',
  value: 'estimatedBudget',
  'assigned employee': 'assignedToInput',
  'assigned employee email': 'assignedToInput',
  'assigned to': 'assignedToInput',
  assignee: 'assignedToInput',
  'initial notes': 'initialNotes',
  notes: 'initialNotes',
  'next follow-up date': 'nextFollowUpAt',
  'next follow up': 'nextFollowUpAt',
  'follow up date': 'nextFollowUpAt',
};

function matchEnumCaseInsensitive(val: string | null | undefined, allowed: readonly string[], fallback: string): string {
  if (!val) return fallback;
  const trimmed = val.trim().toLowerCase();
  const found = allowed.find((a) => a.toLowerCase() === trimmed);
  return found ?? fallback;
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(current.trim());
        current = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(current.trim());
        rows.push(row);
        row = [];
        current = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(current.trim());
        rows.push(row);
        row = [];
        current = '';
      } else {
        current += ch;
      }
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function mapTableToRows(table: string[][]): ParsedImportRow[] {
  if (table.length < 2) {
    throw new AppError(400, 'EMPTY_IMPORT_FILE', 'File must contain a header row and at least one data row');
  }

  const rawHeaders = table[0].map((h) => h.trim().toLowerCase().replace(/[_-]+/g, ' '));
  const fieldByCol = rawHeaders.map((h) => HEADER_ALIASES[h] ?? null);

  if (!fieldByCol.includes('businessName') || !fieldByCol.includes('phone')) {
    throw new AppError(
      400,
      'MISSING_REQUIRED_COLUMNS',
      'File must include "Business Name" and "Phone Number" columns'
    );
  }

  const parsed: ParsedImportRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const cells = table[i];
    const record: Record<string, string> = {};
    fieldByCol.forEach((field, colIdx) => {
      if (field && cells[colIdx] !== undefined) {
        record[field] = String(cells[colIdx]).trim();
      }
    });

    // Skip completely blank lines
    if (!record.businessName && !record.phone && !record.email) continue;

    const rawBudget = (record.estimatedBudget ?? '0').replace(/[^0-9.]/g, '');
    let followUpIso: string | null = null;
    if (record.nextFollowUpAt) {
      const d = new Date(record.nextFollowUpAt);
      if (!Number.isNaN(d.getTime())) followUpIso = d.toISOString();
    }

    parsed.push({
      rowNumber: i + 1,
      businessName: record.businessName ?? '',
      contactPerson: record.contactPerson || null,
      phone: record.phone ?? '',
      email: record.email || null,
      websiteUrl: record.websiteUrl || null,
      businessCategory: record.businessCategory || null,
      businessLocation: record.businessLocation || null,
      leadSource: matchEnumCaseInsensitive(record.leadSource, LEAD_SOURCES, 'Other'),
      serviceRequired: matchEnumCaseInsensitive(record.serviceRequired, SERVICES_REQUIRED, 'Other'),
      estimatedBudget: Number(rawBudget || 0) || 0,
      assignedToInput: record.assignedToInput || null,
      initialNotes: record.initialNotes || null,
      nextFollowUpAt: followUpIso,
    });
  }

  if (parsed.length === 0) {
    throw new AppError(400, 'NO_DATA_ROWS', 'No lead rows found in the uploaded file');
  }

  if (parsed.length > 500) {
    throw new AppError(400, 'IMPORT_LIMIT_EXCEEDED', 'Maximum 500 leads can be imported per file');
  }

  return parsed;
}

export async function parseImportFile(
  fileName: string,
  fileBase64: string
): Promise<ParsedImportRow[]> {
  const buf = Buffer.from(fileBase64, 'base64');
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.csv')) {
    const table = parseCsvLines(buf.toString('utf8'));
    return mapTableToRows(table);
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buf as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError(400, 'INVALID_EXCEL', 'Excel file contains no worksheets');
    }

    const table: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const vals = row.values as Array<unknown>;
      // ExcelJS row.values is 1-indexed
      const rowStrings = vals.slice(1).map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (cell instanceof Date) return cell.toISOString();
        if (typeof cell === 'object' && 'text' in (cell as Record<string, unknown>)) {
          return String((cell as { text: unknown }).text ?? '');
        }
        return String(cell).trim();
      });
      table.push(rowStrings);
    });

    return mapTableToRows(table);
  }

  throw new AppError(400, 'UNSUPPORTED_FILE', 'Please upload a .csv or .xlsx Excel file');
}

export async function processBulkLeadImport(
  db: Firestore,
  actor: AuthUser,
  input: {
    fileName: string;
    fileBase64: string;
    dryRun: boolean;
    overrideDuplicates?: boolean;
    duplicateOverrideReason?: string | null;
  },
  ipAddress?: string
) {
  const rows = await parseImportFile(input.fileName, input.fileBase64);

  if (!input.dryRun && input.overrideDuplicates) {
    if (actor.role !== 'SUPER_ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Only Super Admin can override duplicate leads');
    }
    if (!input.duplicateOverrideReason || input.duplicateOverrideReason.trim().length < 5) {
      throw new AppError(
        400,
        'OVERRIDE_REASON_REQUIRED',
        'Admin duplicate override requires a clear reason (at least 5 characters)'
      );
    }
  }

  // Fetch existing normalized phones/emails & active users once for fast O(1) validation
  const [existingLeadsSnap, usersSnap] = await Promise.all([
    db.collection('leads').get(),
    db.collection('users').where('is_active', '==', true).get(),
  ]);

  const existingPhones = new Set<string>();
  const existingEmails = new Set<string>();
  for (const doc of existingLeadsSnap.docs) {
    const d = doc.data();
    if (d.normalized_phone) existingPhones.add(String(d.normalized_phone));
    if (d.normalized_email) existingEmails.add(String(d.normalized_email));
  }

  const usersByEmail = new Map<string, { id: string; name: string }>();
  const usersByName = new Map<string, { id: string; name: string }>();
  for (const doc of usersSnap.docs) {
    const d = doc.data();
    const entry = { id: doc.id, name: String(d.name) };
    if (d.email) usersByEmail.set(String(d.email).toLowerCase(), entry);
    usersByName.set(String(d.name).toLowerCase(), entry);
  }

  const seenBatchPhones = new Set<string>();
  const seenBatchEmails = new Set<string>();

  const evaluations: ImportRowEvaluation[] = [];
  const rowsToInsert: Array<{
    row: ParsedImportRow;
    assigneeId: string;
    assigneeName: string;
    isDuplicate: boolean;
  }> = [];

  for (const row of rows) {
    const normPhone = normalizePhone(row.phone);
    const normEmail = normalizeEmail(row.email);

    let assigneeId = actor.id;
    let assigneeName = actor.name;
    if (actor.role === 'SUPER_ADMIN' && row.assignedToInput) {
      const key = row.assignedToInput.trim().toLowerCase();
      const matched = usersByEmail.get(key) ?? usersByName.get(key);
      if (matched) {
        assigneeId = matched.id;
        assigneeName = matched.name;
      }
    }

    if (row.businessName.trim().length < 2) {
      evaluations.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName || '(Missing)',
        phone: row.phone,
        email: row.email,
        leadSource: row.leadSource,
        serviceRequired: row.serviceRequired,
        estimatedBudget: row.estimatedBudget,
        assignedToName: assigneeName,
        status: 'ERROR',
        message: 'Business Name must be at least 2 characters',
      });
      continue;
    }

    if (normPhone.length < 7) {
      evaluations.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        phone: row.phone || '(Missing)',
        email: row.email,
        leadSource: row.leadSource,
        serviceRequired: row.serviceRequired,
        estimatedBudget: row.estimatedBudget,
        assignedToName: assigneeName,
        status: 'ERROR',
        message: 'Phone Number must contain at least 7 digits',
      });
      continue;
    }

    const isExistingDup =
      existingPhones.has(normPhone) || (normEmail !== null && existingEmails.has(normEmail));
    const isIntraFileDup =
      seenBatchPhones.has(normPhone) || (normEmail !== null && seenBatchEmails.has(normEmail));

    seenBatchPhones.add(normPhone);
    if (normEmail) seenBatchEmails.add(normEmail);

    if (isExistingDup || isIntraFileDup) {
      const dupMsg = isIntraFileDup
        ? 'Duplicate phone/email inside uploaded file'
        : 'Matches an existing lead in CRM';

      evaluations.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        phone: row.phone,
        email: row.email,
        leadSource: row.leadSource,
        serviceRequired: row.serviceRequired,
        estimatedBudget: row.estimatedBudget,
        assignedToName: assigneeName,
        status: 'DUPLICATE',
        message: dupMsg,
      });

      if (input.overrideDuplicates && actor.role === 'SUPER_ADMIN') {
        rowsToInsert.push({ row, assigneeId, assigneeName, isDuplicate: true });
      }
      continue;
    }

    evaluations.push({
      rowNumber: row.rowNumber,
      businessName: row.businessName,
      phone: row.phone,
      email: row.email,
      leadSource: row.leadSource,
      serviceRequired: row.serviceRequired,
      estimatedBudget: row.estimatedBudget,
      assignedToName: assigneeName,
      status: 'VALID',
      message: 'Ready to import',
    });
    rowsToInsert.push({ row, assigneeId, assigneeName, isDuplicate: false });
  }

  const summary = {
    totalRows: evaluations.length,
    validCount: evaluations.filter((e) => e.status === 'VALID').length,
    duplicateCount: evaluations.filter((e) => e.status === 'DUPLICATE').length,
    errorCount: evaluations.filter((e) => e.status === 'ERROR').length,
  };

  if (input.dryRun) {
    return { dryRun: true, summary, rows: evaluations };
  }

  if (rowsToInsert.length === 0) {
    throw new AppError(400, 'NOTHING_TO_IMPORT', 'No valid leads available to import');
  }

  const newStage = PIPELINE_STAGES.find((s) => s.slug === 'new')!;
  const now = nowUtcIso();

  // Reserve sequential TL-00001 IDs atomically
  const startSeq = await db.runTransaction(async (tx) => {
    const counterRef = db.collection('counters').doc('leads');
    const snap = await tx.get(counterRef);
    const current = snap.exists ? Number(snap.data()?.seq ?? 0) : 0;
    tx.set(counterRef, { seq: current + rowsToInsert.length }, { merge: true });
    return current + 1;
  });

  // Firestore batch supports up to 500 writes per batch; each lead writes 3-4 docs, so chunk by 100 leads
  const createdLeadCodes: string[] = [];
  for (let offset = 0; offset < rowsToInsert.length; offset += 100) {
    const chunk = rowsToInsert.slice(offset, offset + 100);
    const batch = db.batch();

    chunk.forEach((item, idx) => {
      const seq = startSeq + offset + idx;
      const code = formatLeadCode(seq);
      createdLeadCodes.push(code);

      const leadRef = db.collection('leads').doc();
      const leadId = leadRef.id;
      const { row, assigneeId, assigneeName, isDuplicate } = item;

      batch.set(leadRef, {
        id: leadId,
        lead_seq: seq,
        lead_code: code,
        business_name: row.businessName.trim(),
        contact_person: row.contactPerson,
        phone: row.phone.trim(),
        normalized_phone: normalizePhone(row.phone),
        email: row.email,
        normalized_email: normalizeEmail(row.email),
        website_url: row.websiteUrl,
        business_category: row.businessCategory,
        business_location: row.businessLocation,
        lead_source: row.leadSource,
        service_required: row.serviceRequired,
        estimated_budget: row.estimatedBudget,
        stage_slug: newStage.slug,
        stage_name: newStage.name,
        stage_color: newStage.colorHex,
        is_won: 0,
        is_lost: 0,
        lost_reason: null,
        won_at: null,
        created_by: actor.id,
        created_by_name: actor.name,
        assigned_to: assigneeId,
        assigned_to_name: assigneeName,
        initial_notes: row.initialNotes,
        last_contact_at: null,
        next_follow_up_at: row.nextFollowUpAt,
        is_archived: 0,
        archived_at: null,
        archived_by: null,
        duplicate_override_reason: isDuplicate
          ? input.duplicateOverrideReason?.trim() ?? null
          : null,
        is_demo: 0,
        created_at: now,
        updated_at: now,
      });

      const actRef = db.collection('lead_activities').doc();
      batch.set(actRef, {
        id: actRef.id,
        lead_id: leadId,
        activity_type: 'Note',
        description: `[Bulk Import] Lead imported by ${actor.name} from ${input.fileName} (${row.leadSource} — ${row.serviceRequired}).`,
        created_by: actor.id,
        created_by_name: actor.name,
        created_by_designation: actor.designation,
        previous_stage_slug: null,
        previous_stage_name: null,
        new_stage_slug: newStage.slug,
        new_stage_name: newStage.name,
        next_follow_up_at: row.nextFollowUpAt,
        created_at: now,
      });

      if (row.nextFollowUpAt) {
        const fuRef = db.collection('follow_ups').doc();
        batch.set(fuRef, {
          id: fuRef.id,
          lead_id: leadId,
          lead_code: code,
          business_name: row.businessName.trim(),
          contact_person: row.contactPerson,
          phone: row.phone.trim(),
          stage_name: newStage.name,
          stage_color: newStage.colorHex,
          assigned_to: assigneeId,
          assigned_to_name: assigneeName,
          created_by: actor.id,
          created_by_name: actor.name,
          due_at: row.nextFollowUpAt,
          priority: 'MEDIUM',
          notes: 'Follow-up scheduled via bulk import.',
          status: 'PENDING',
          completed_at: null,
          completion_activity_id: null,
          created_at: now,
          updated_at: now,
        });
      }

      batch.set(db.collection('deals').doc(leadId), {
        id: leadId,
        lead_id: leadId,
        title: `${row.businessName.trim()} — ${row.serviceRequired}`,
        deal_value: row.estimatedBudget,
        stage_slug: newStage.slug,
        closed_by: null,
        closed_by_name: null,
        status: 'OPEN',
        lost_reason: null,
        closed_at: null,
        created_at: now,
        updated_at: now,
      });
    });

    await batch.commit();
  }

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEADS_BULK_IMPORTED',
    entityType: 'LEAD',
    entityId: `${createdLeadCodes[0]}..${createdLeadCodes[createdLeadCodes.length - 1]}`,
    details: {
      fileName: input.fileName,
      importedCount: rowsToInsert.length,
      skippedDuplicates: input.overrideDuplicates ? 0 : summary.duplicateCount,
      errors: summary.errorCount,
    },
    reason: input.overrideDuplicates ? input.duplicateOverrideReason ?? null : null,
    ipAddress,
  });

  await notifySuperAdmins(db, {
    type: 'NEW_LEAD',
    title: `Bulk Import: ${rowsToInsert.length} Leads Added`,
    message: `${actor.name} imported ${rowsToInsert.length} leads (${createdLeadCodes[0]} to ${createdLeadCodes[createdLeadCodes.length - 1]}) from ${input.fileName}.`,
    createdBy: actor.id,
    createdByName: actor.name,
    excludeUserId: actor.id,
  });

  return {
    dryRun: false,
    importedCount: rowsToInsert.length,
    leadCodes: createdLeadCodes,
    summary,
    rows: evaluations,
  };
}

export async function generateImportTemplate(format: 'csv' | 'xlsx'): Promise<{
  contentType: string;
  filename: string;
  body: string | Buffer;
}> {
  const columns = [
    'Business Name',
    'Contact Person',
    'Phone Number',
    'Email',
    'Website URL',
    'Business Category',
    'Business Location',
    'Lead Source',
    'Service Required',
    'Estimated Budget',
    'Assigned Employee Email',
    'Initial Notes',
    'Next Follow-up Date',
  ];

  const example = [
    'Apex Dental Clinic',
    'Dr. Rahul Sharma',
    '+91 98260 12345',
    'rahul@apexdental.in',
    'https://apexdental.in',
    'Healthcare',
    'Indore, MP',
    'Google Maps',
    'Business Website',
    '60000',
    'atharv@techlifa.com',
    'Interested in website + appointment booking.',
    '2026-12-20 11:00',
  ];

  if (format === 'csv') {
    const csv = `${columns.join(',')}\r\n${example.map((v) => `"${v}"`).join(',')}\r\n`;
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: 'techlifa-leads-import-template.csv',
      body: csv,
    };
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Leads_Import');
  sheet.columns = columns.map((h) => ({ header: h, key: h, width: 22 }));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3D2E' } };
  sheet.addRow(example);

  const buf = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: 'techlifa-leads-import-template.xlsx',
    body: buf,
  };
}
