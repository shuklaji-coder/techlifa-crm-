import ExcelJS from 'exceljs';
import { Firestore } from 'firebase-admin/firestore';
import * as XLSX from 'xlsx';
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

export type CrmImportField =
  | 'businessName'
  | 'contactPerson'
  | 'phone'
  | 'email'
  | 'websiteUrl'
  | 'businessCategory'
  | 'businessLocation'
  | 'leadSource'
  | 'serviceRequired'
  | 'estimatedBudget'
  | 'assignedToInput'
  | 'initialNotes'
  | 'nextFollowUpAt';

export type ColumnMapping = Partial<Record<CrmImportField, number | null>>;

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

const FIELD_PATTERNS: Array<{ field: CrmImportField; exact: string[]; partial: string[] }> = [
  {
    field: 'businessName',
    exact: ['business name', 'business', 'company name', 'company', 'firm', 'firm name', 'shop name', 'organization', 'org', 'enterprise', 'client', 'title', 'account name', 'lead name', 'party name'],
    partial: ['business', 'company', 'firm', 'shop', 'store', 'clinic', 'enterprise', 'org', 'title', 'account', 'vendor', 'brand'],
  },
  {
    field: 'contactPerson',
    exact: ['contact person', 'contact name', 'person', 'owner', 'owner name', 'founder', 'director', 'manager', 'poc', 'customer name', 'client name', 'full name', 'first name', 'name'],
    partial: ['contact person', 'contact name', 'owner', 'founder', 'director', 'manager', 'customer', 'poc', 'representative'],
  },
  {
    field: 'phone',
    exact: ['phone number', 'phone', 'mobile', 'mobile number', 'mob', 'mob no', 'contact no', 'contact number', 'tel', 'telephone', 'whatsapp', 'whatsapp number', 'wa', 'cell', 'ph', 'ph no', 'number', 'phone no'],
    partial: ['phone', 'mobile', 'mob', 'whatsapp', 'tel', 'cell', 'call', 'contact no', 'ph no'],
  },
  {
    field: 'email',
    exact: ['email', 'email address', 'e-mail', 'mail', 'gmail', 'email id'],
    partial: ['email', 'e-mail', 'mail'],
  },
  {
    field: 'websiteUrl',
    exact: ['website url', 'website', 'web', 'site', 'url', 'domain', 'web link', 'link'],
    partial: ['website', 'domain', 'url', 'homepage'],
  },
  {
    field: 'businessCategory',
    exact: ['business category', 'category', 'industry', 'niche', 'segment', 'sector', 'vertical', 'type'],
    partial: ['category', 'industry', 'niche', 'sector', 'segment', 'vertical'],
  },
  {
    field: 'businessLocation',
    exact: ['business location', 'location', 'city', 'address', 'area', 'state', 'place', 'region', 'locality', 'pincode', 'pin'],
    partial: ['location', 'city', 'address', 'area', 'state', 'region', 'locality', 'town'],
  },
  {
    field: 'leadSource',
    exact: ['lead source', 'source', 'channel', 'platform', 'origin', 'medium', 'campaign', 'from'],
    partial: ['source', 'channel', 'platform', 'campaign', 'origin'],
  },
  {
    field: 'serviceRequired',
    exact: ['service required', 'service', 'requirement', 'services', 'need', 'product', 'project', 'scope', 'looking for', 'interest'],
    partial: ['service', 'requirement', 'looking for', 'scope', 'project', 'need'],
  },
  {
    field: 'estimatedBudget',
    exact: ['estimated budget', 'budget', 'deal value', 'value', 'amount', 'price', 'cost', 'estimate', 'worth', 'revenue'],
    partial: ['budget', 'amount', 'price', 'value', 'cost', 'worth', 'estimate'],
  },
  {
    field: 'assignedToInput',
    exact: ['assigned employee email', 'assigned employee', 'assigned to', 'assignee', 'owner email', 'sales rep', 'employee', 'executive', 'staff'],
    partial: ['assign', 'assignee', 'employee', 'executive', 'sales rep'],
  },
  {
    field: 'initialNotes',
    exact: ['initial notes', 'notes', 'note', 'remarks', 'remark', 'comments', 'comment', 'description', 'details', 'summary', 'feedback', 'info'],
    partial: ['note', 'remark', 'comment', 'desc', 'detail', 'feedback', 'summary'],
  },
  {
    field: 'nextFollowUpAt',
    exact: ['next follow-up date', 'next follow up', 'follow up date', 'followup date', 'follow up', 'followup', 'callback', 'reminder', 'due date'],
    partial: ['follow', 'callback', 'reminder', 'due'],
  },
];

function cleanCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString();
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    // Avoid scientific notation for 10+ digit phone numbers
    return Number.isInteger(cell) ? String(cell) : String(cell);
  }
  return String(cell).trim();
}

function normalizePhoneCell(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+(\.\d+)?e\+\d+$/i.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return String(Math.round(num));
  }
  return trimmed;
}

function fuzzyMatchSource(raw: string | null | undefined): string {
  if (!raw) return 'Other';
  const v = raw.trim().toLowerCase();
  const exact = LEAD_SOURCES.find((s) => s.toLowerCase() === v);
  if (exact) return exact;
  if (v.includes('map') || v.includes('gmb') || v.includes('google')) return 'Google Maps';
  if (v.includes('linked')) return 'LinkedIn';
  if (v.includes('insta') || v.includes('ig')) return 'Instagram';
  if (v.includes('fb') || v.includes('face')) return 'Facebook';
  if (v.includes('ref')) return 'Referral';
  if (v.includes('web') || v.includes('site') || v.includes('form')) return 'Website';
  if (v.includes('cold') || v.includes('call') || v.includes('tele')) return 'Cold Calling';
  if (v.includes('walk')) return 'Walk-in';
  return 'Other';
}

function fuzzyMatchService(raw: string | null | undefined): string {
  if (!raw) return 'Other';
  const v = raw.trim().toLowerCase();
  const exact = SERVICES_REQUIRED.find((s) => s.toLowerCase() === v);
  if (exact) return exact;
  if (v.includes('ecom') || v.includes('e-com') || v.includes('shopify') || v.includes('woo') || v.includes('store')) {
    return 'E-commerce Website';
  }
  if (v.includes('mobile') || v.includes('app') && !v.includes('web app') || v.includes('android') || v.includes('ios') || v.includes('flutter')) {
    return 'Mobile Application';
  }
  if (v.includes('redesign') || v.includes('revamp') || v.includes('re-design')) {
    return 'Website Redesign';
  }
  if (v.includes('maint') || v.includes('amc') || v.includes('support') || v.includes('seo')) {
    return 'Maintenance';
  }
  if (v.includes('web app') || v.includes('webapp') || v.includes('saas') || v.includes('portal') || v.includes('crm') || v.includes('erp') || v.includes('software')) {
    return 'Web Application';
  }
  if (v.includes('web') || v.includes('site') || v.includes('landing')) {
    return 'Business Website';
  }
  return 'Other';
}

function detectCsvDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = 0;
  for (const delim of candidates) {
    const count = firstLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const delim = detectCsvDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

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
      } else if (ch === delim) {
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

function findHeaderRowIndex(table: string[][]): number {
  const scanLimit = Math.min(table.length, 8);
  let bestIdx = 0;
  let bestScore = -1;

  for (let r = 0; r < scanLimit; r++) {
    const cells = table[r];
    const nonEmpty = cells.filter((c) => c.trim().length > 0);
    if (nonEmpty.length < 2) continue;

    let matchScore = nonEmpty.length;
    for (const c of nonEmpty) {
      const norm = c.toLowerCase().replace(/[_-]+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim();
      for (const fp of FIELD_PATTERNS) {
        if (fp.exact.includes(norm) || fp.partial.some((p) => norm.includes(p))) {
          matchScore += 5;
          break;
        }
      }
    }

    if (matchScore > bestScore) {
      bestScore = matchScore;
      bestIdx = r;
    }
  }

  return bestIdx;
}

export function autoDetectColumnMapping(headers: string[], dataRows: string[][]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const usedCols = new Set<number>();

  const normHeaders = headers.map((h) =>
    h.toLowerCase().replace(/[_-]+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim()
  );

  // Pass 1: Exact header match
  for (const fp of FIELD_PATTERNS) {
    const idx = normHeaders.findIndex((h, i) => !usedCols.has(i) && fp.exact.includes(h));
    if (idx !== -1) {
      mapping[fp.field] = idx;
      usedCols.add(idx);
    }
  }

  // Pass 2: Partial header match
  for (const fp of FIELD_PATTERNS) {
    if (mapping[fp.field] !== undefined) continue;
    const idx = normHeaders.findIndex(
      (h, i) => !usedCols.has(i) && fp.partial.some((p) => h.includes(p))
    );
    if (idx !== -1) {
      mapping[fp.field] = idx;
      usedCols.add(idx);
    }
  }

  // Pass 3: Content-based inference for phone, email, website, businessName
  const sample = dataRows.slice(0, 12);
  if (sample.length > 0) {
    if (mapping.phone === undefined) {
      let bestCol = -1;
      let bestHits = 0;
      for (let c = 0; c < headers.length; c++) {
        if (usedCols.has(c)) continue;
        const vals = sample.map((r) => normalizePhoneCell(r[c] ?? '')).filter(Boolean);
        const hits = vals.filter((v) => {
          const digits = v.replace(/\D/g, '');
          return digits.length >= 7 && digits.length <= 15 && !v.includes('@') && !v.includes('http');
        }).length;
        if (hits > bestHits && hits >= Math.ceil(vals.length * 0.4)) {
          bestHits = hits;
          bestCol = c;
        }
      }
      if (bestCol !== -1) {
        mapping.phone = bestCol;
        usedCols.add(bestCol);
      }
    }

    if (mapping.email === undefined) {
      for (let c = 0; c < headers.length; c++) {
        if (usedCols.has(c)) continue;
        const vals = sample.map((r) => (r[c] ?? '').trim()).filter(Boolean);
        const hits = vals.filter((v) => v.includes('@') && v.includes('.')).length;
        if (vals.length > 0 && hits >= Math.ceil(vals.length * 0.4)) {
          mapping.email = c;
          usedCols.add(c);
          break;
        }
      }
    }

    if (mapping.websiteUrl === undefined) {
      for (let c = 0; c < headers.length; c++) {
        if (usedCols.has(c)) continue;
        const vals = sample.map((r) => (r[c] ?? '').trim().toLowerCase()).filter(Boolean);
        const hits = vals.filter((v) => v.startsWith('http') || v.startsWith('www.')).length;
        if (vals.length > 0 && hits >= Math.ceil(vals.length * 0.4)) {
          mapping.websiteUrl = c;
          usedCols.add(c);
          break;
        }
      }
    }

    if (mapping.businessName === undefined) {
      // Fallback: if contactPerson captured "Name", promote it or pick first unused text column
      const firstTextCol = headers.findIndex((_, c) => !usedCols.has(c));
      if (firstTextCol !== -1) {
        mapping.businessName = firstTextCol;
        usedCols.add(firstTextCol);
      } else if (mapping.contactPerson !== undefined) {
        mapping.businessName = mapping.contactPerson;
        delete mapping.contactPerson;
      }
    }
  }

  return mapping;
}

export async function parseAnySpreadsheet(
  fileName: string,
  fileBase64: string
): Promise<{ headers: string[]; dataRows: string[][] }> {
  const buf = Buffer.from(fileBase64, 'base64');
  const lower = fileName.toLowerCase();

  let rawTable: string[][] = [];

  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    rawTable = parseDelimitedText(buf.toString('utf8'));
  } else {
    // Handles .xlsx, .xls, .xlsm, .xlsb, .ods, and fallback formats via SheetJS
    try {
      const wb = XLSX.read(buf, { type: 'buffer', cellDates: true, raw: false });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        throw new AppError(400, 'INVALID_EXCEL', 'Spreadsheet contains no worksheets');
      }
      const sheet = wb.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      rawTable = matrix
        .map((row) => row.map(cleanCellValue))
        .filter((row) => row.some((c) => c.length > 0));
    } catch (err) {
      if (err instanceof AppError) throw err;
      // Fallback to text/delimited parser if an .xls file is actually HTML/CSV
      const asText = buf.toString('utf8');
      rawTable = parseDelimitedText(asText);
    }
  }

  if (rawTable.length < 2) {
    throw new AppError(
      400,
      'EMPTY_IMPORT_FILE',
      'File must contain a header row and at least one data row'
    );
  }

  const headerIdx = findHeaderRowIndex(rawTable);
  const maxCols = Math.max(...rawTable.slice(headerIdx).map((r) => r.length));
  const rawHeaders = rawTable[headerIdx];

  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const label = (rawHeaders[c] ?? '').trim();
    headers.push(label || `Column ${c + 1}`);
  }

  const dataRows = rawTable
    .slice(headerIdx + 1)
    .map((row) => {
      const padded = [...row];
      while (padded.length < maxCols) padded.push('');
      return padded.slice(0, maxCols);
    })
    .filter((row) => row.some((c) => c.trim().length > 0));

  if (dataRows.length === 0) {
    throw new AppError(400, 'NO_DATA_ROWS', 'No lead data rows found in the uploaded file');
  }
  if (dataRows.length > 500) {
    throw new AppError(400, 'IMPORT_LIMIT_EXCEEDED', 'Maximum 500 leads can be imported per file');
  }

  return { headers, dataRows };
}

function cleanPlaceholder(val: string | null | undefined): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (/^(n\/a|na|none|nil|null|-|--|—|\.+)$/i.test(trimmed)) return '';
  return trimmed;
}

function buildRowsFromMapping(
  headers: string[],
  dataRows: string[][],
  mapping: ColumnMapping,
  includeExtraColumnsAsNotes: boolean
): ParsedImportRow[] {
  const mappedIndices = new Set<number>(
    Object.values(mapping).filter((v): v is number => typeof v === 'number' && v >= 0)
  );

  const getCell = (row: string[], field: CrmImportField): string => {
    const idx = mapping[field];
    if (typeof idx !== 'number' || idx < 0 || idx >= row.length) return '';
    return cleanPlaceholder(row[idx]);
  };

  return dataRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const contactPerson = getCell(row, 'contactPerson') || null;
    const rawBusiness = getCell(row, 'businessName');
    const phone = normalizePhoneCell(getCell(row, 'phone'));
    const rawEmail = getCell(row, 'email');
    const email = rawEmail && rawEmail.includes('@') ? rawEmail : null;
    const websiteUrl = getCell(row, 'websiteUrl') || null;
    const businessCategory = getCell(row, 'businessCategory') || null;
    const businessLocation = getCell(row, 'businessLocation') || null;
    const rawSource = getCell(row, 'leadSource');
    const rawService = getCell(row, 'serviceRequired');
    const rawBudget = getCell(row, 'estimatedBudget').replace(/[^0-9.]/g, '');

    let followUpIso: string | null = null;
    const rawFollowUp = getCell(row, 'nextFollowUpAt');
    if (rawFollowUp) {
      const d = new Date(rawFollowUp);
      if (!Number.isNaN(d.getTime())) followUpIso = d.toISOString();
    }

    const noteParts: string[] = [];
    const baseNotes = getCell(row, 'initialNotes');
    if (baseNotes) noteParts.push(baseNotes);

    const matchedSource = fuzzyMatchSource(rawSource);
    if (rawSource && matchedSource === 'Other' && rawSource.toLowerCase() !== 'other') {
      noteParts.push(`Original Source: ${rawSource}`);
    }
    const matchedService = fuzzyMatchService(rawService);
    if (rawService && matchedService === 'Other' && rawService.toLowerCase() !== 'other') {
      noteParts.push(`Original Service: ${rawService}`);
    }

    if (includeExtraColumnsAsNotes) {
      const extras: string[] = [];
      for (let c = 0; c < headers.length; c++) {
        if (mappedIndices.has(c)) continue;
        const val = cleanPlaceholder(row[c]);
        if (val) extras.push(`${headers[c]}: ${val}`);
      }
      if (extras.length > 0) {
        noteParts.push(extras.join(' | '));
      }
    }

    const businessName =
      rawBusiness ||
      contactPerson ||
      (email ? email.split('@')[0] : '') ||
      (websiteUrl ? websiteUrl.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] : '') ||
      (phone ? `Lead ${phone}` : '') ||
      (businessLocation ? `Lead (${businessLocation})` : '') ||
      `Unnamed Lead (Row ${rowNumber})`;

    return {
      rowNumber,
      businessName,
      contactPerson,
      phone,
      email,
      websiteUrl,
      businessCategory,
      businessLocation,
      leadSource: matchedSource,
      serviceRequired: matchedService,
      estimatedBudget: Number(rawBudget || 0) || 0,
      assignedToInput: getCell(row, 'assignedToInput') || null,
      initialNotes: noteParts.length > 0 ? noteParts.join(' • ') : null,
      nextFollowUpAt: followUpIso,
    };
  });
}

export async function processBulkLeadImport(
  db: Firestore,
  actor: AuthUser,
  input: {
    fileName: string;
    fileBase64: string;
    dryRun: boolean;
    columnMapping?: ColumnMapping;
    includeExtraColumnsAsNotes?: boolean;
    overrideDuplicates?: boolean;
    duplicateOverrideReason?: string | null;
  },
  ipAddress?: string
) {
  const { headers, dataRows } = await parseAnySpreadsheet(input.fileName, input.fileBase64);
  const effectiveMapping: ColumnMapping =
    input.columnMapping && Object.keys(input.columnMapping).length > 0
      ? input.columnMapping
      : autoDetectColumnMapping(headers, dataRows);

  const rows = buildRowsFromMapping(
    headers,
    dataRows,
    effectiveMapping,
    input.includeExtraColumnsAsNotes ?? true
  );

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

    const hasUsablePhone = normPhone.length >= 7;

    const isExistingDup =
      (hasUsablePhone && existingPhones.has(normPhone)) ||
      (normEmail !== null && existingEmails.has(normEmail));
    const isIntraFileDup =
      (hasUsablePhone && seenBatchPhones.has(normPhone)) ||
      (normEmail !== null && seenBatchEmails.has(normEmail));

    if (hasUsablePhone) seenBatchPhones.add(normPhone);
    if (normEmail) seenBatchEmails.add(normEmail);

    if (isExistingDup || isIntraFileDup) {
      const dupMsg = isIntraFileDup
        ? 'Duplicate phone/email inside uploaded file'
        : 'Matches an existing lead in CRM';

      evaluations.push({
        rowNumber: row.rowNumber,
        businessName: row.businessName,
        phone: row.phone || '—',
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

    const readyNote = !hasUsablePhone
      ? 'Ready (missing phone)'
      : row.businessName.startsWith('Unnamed Lead')
        ? 'Ready (missing business name)'
        : 'Ready to import';

    evaluations.push({
      rowNumber: row.rowNumber,
      businessName: row.businessName,
      phone: row.phone || '—',
      email: row.email,
      leadSource: row.leadSource,
      serviceRequired: row.serviceRequired,
      estimatedBudget: row.estimatedBudget,
      assignedToName: assigneeName,
      status: 'VALID',
      message: readyNote,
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
    return {
      dryRun: true,
      headers,
      mapping: effectiveMapping,
      sampleRows: dataRows.slice(0, 3),
      summary,
      rows: evaluations,
    };
  }

  if (rowsToInsert.length === 0) {
    throw new AppError(400, 'NOTHING_TO_IMPORT', 'No valid leads available to import');
  }

  const newStage = PIPELINE_STAGES.find((s) => s.slug === 'new')!;
  const now = nowUtcIso();

  const startSeq = await db.runTransaction(async (tx) => {
    const counterRef = db.collection('counters').doc('leads');
    const snap = await tx.get(counterRef);
    const current = snap.exists ? Number(snap.data()?.seq ?? 0) : 0;
    tx.set(counterRef, { seq: current + rowsToInsert.length }, { merge: true });
    return current + 1;
  });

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
        normalized_phone: normalizePhone(row.phone).length >= 7 ? normalizePhone(row.phone) : '',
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
    headers,
    mapping: effectiveMapping,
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
