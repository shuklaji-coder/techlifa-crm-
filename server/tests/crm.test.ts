import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { createApp } from '../src/app.js';
import { setFirebaseForTesting } from '../src/config/firebase.js';
import { seedCoreData, SeededUsers } from '../src/db/seedCore.js';
import { MemoryAuthVerifier, MemoryFirestore } from './memoryFirestore.js';

let app: ReturnType<typeof createApp>;
let seeded: SeededUsers;
let memAuthRef: MemoryAuthVerifier;

const rohanToken = 'test-token:rohan@techlifa.com';
const atharvToken = 'test-token:atharv@techlifa.com';
const ayaanToken = 'test-token:ayaan@techlifa.com';
const ashwiniToken = 'test-token:ashwini@techlifa.com';

beforeAll(async () => {
  const memDb = new MemoryFirestore();
  const memAuth = new MemoryAuthVerifier();
  memAuthRef = memAuth;
  const db = memDb.asFirestore();
  setFirebaseForTesting(db, memAuth);
  seeded = await seedCoreData(db, memAuth);
  app = createApp();
});

describe('Firebase Auth Verification & Health', () => {
  it('verifies Firebase ID token and rejects missing/invalid tokens', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const bad = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer bad-token');
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${rohanToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.user.name).toBe('Rohan Shukla');
    expect(ok.body.user.role).toBe('SUPER_ADMIN');

    // Unauthorized email must be rejected with 403
    await memAuthRef.createUser({
      email: 'stranger@gmail.com',
      password: 'Password123!',
      displayName: 'Stranger',
    });
    const unauthEmail = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer test-token:stranger@gmail.com');
    expect(unauthEmail.status).toBe(403);
    expect(unauthEmail.body.error.code).toBe('USER_NOT_PROVISIONED');
  });
});

describe('Firestore Lead Creation, Duplicate Prevention, RBAC & Ownership', () => {
  let atharvLeadId = '';

  it('auto-sets created_by to Atharv and notifies Founder in Firestore', async () => {
    const res = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({
        businessName: 'Indore Solar Tech',
        contactPerson: 'Ankit Sharma',
        phone: '+91 98260 99999',
        email: 'ankit@indoresolar.in',
        leadSource: 'Cold Calling',
        serviceRequired: 'Business Website',
        estimatedBudget: 50000,
        initialNotes: 'Requested portfolio on WhatsApp.',
        nextFollowUpAt: new Date(Date.now() + 86400000).toISOString(),
      });

    expect(res.status).toBe(201);
    expect(res.body.lead.lead_code).toBe('TL-00001');
    expect(res.body.lead.created_by_name).toBe('Atharv');
    expect(res.body.lead.assigned_to_name).toBe('Atharv');
    atharvLeadId = res.body.lead.id;

    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${rohanToken}`);
    expect(notifRes.status).toBe(200);
    expect(
      notifRes.body.items.some(
        (n: { type: string; lead_id: string }) =>
          n.type === 'NEW_LEAD' && n.lead_id === atharvLeadId
      )
    ).toBe(true);
  });

  it('prevents duplicate lead by normalized phone or email for employees', async () => {
    const dupPhone = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${ayaanToken}`)
      .send({
        businessName: 'Indore Solar Duplicate',
        phone: '09826099999',
        leadSource: 'LinkedIn',
        serviceRequired: 'Business Website',
      });
    expect(dupPhone.status).toBe(409);
    expect(dupPhone.body.error.code).toBe('DUPLICATE_LEAD');

    const dupEmail = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${ayaanToken}`)
      .send({
        businessName: 'Different Phone Same Email',
        phone: '9911223344',
        email: 'ANKIT@INDORESOLAR.IN',
        leadSource: 'Website',
        serviceRequired: 'Web Application',
      });
    expect(dupEmail.status).toBe(409);
  });

  it('allows Super Admin to override duplicate warning with an audit reason', async () => {
    const warnRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({
        businessName: 'Indore Solar Branch 2',
        phone: '9826099999',
        leadSource: 'Referral',
        serviceRequired: 'Mobile Application',
      });
    expect(warnRes.status).toBe(409);
    expect(warnRes.body.error.code).toBe('DUPLICATE_LEAD_WARNING');

    const overrideRes = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({
        businessName: 'Indore Solar Branch 2',
        phone: '9826099999',
        leadSource: 'Referral',
        serviceRequired: 'Mobile Application',
        overrideDuplicate: true,
        duplicateOverrideReason: 'Separate commercial division with separate decision maker.',
      });
    expect(overrideRes.status).toBe(201);
    expect(overrideRes.body.lead.lead_code).toBe('TL-00002');

    const auditRes = await request(app)
      .get('/api/audit-logs?action=DUPLICATE_LEAD_OVERRIDE')
      .set('Authorization', `Bearer ${rohanToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.items.length).toBeGreaterThan(0);
  });

  it('blocks Ayaan from accessing Atharv private assigned lead and blocks employee admin routes', async () => {
    const viewOther = await request(app)
      .get(`/api/leads/${atharvLeadId}`)
      .set('Authorization', `Bearer ${ayaanToken}`);
    expect(viewOther.status).toBe(403);

    const listAyaan = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${ayaanToken}`);
    expect(listAyaan.status).toBe(200);
    expect(listAyaan.body.items.some((l: { id: string }) => l.id === atharvLeadId)).toBe(false);

    const archiveAttempt = await request(app)
      .post(`/api/leads/${atharvLeadId}/archive`)
      .set('Authorization', `Bearer ${atharvToken}`);
    expect(archiveAttempt.status).toBe(403);

    const ownershipAttempt = await request(app)
      .patch(`/api/leads/${atharvLeadId}`)
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({ assignedTo: seeded.ayaanId });
    expect(ownershipAttempt.status).toBe(403);

    const auditAttempt = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${ashwiniToken}`);
    expect(auditAttempt.status).toBe(403);

    const reportAttempt = await request(app)
      .get('/api/reports/revenue')
      .set('Authorization', `Bearer ${ayaanToken}`);
    expect(reportAttempt.status).toBe(403);
  });

  it('enforces mandatory lost reason and activity record on follow-up completion', async () => {
    const lostNoReason = await request(app)
      .patch(`/api/leads/${atharvLeadId}/stage`)
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({ stageSlug: 'lost' });
    expect(lostNoReason.status).toBe(400);
    expect(lostNoReason.body.error.code).toBe('LOST_REASON_REQUIRED');

    const fuList = await request(app)
      .get('/api/follow-ups?bucket=all')
      .set('Authorization', `Bearer ${atharvToken}`);
    expect(fuList.status).toBe(200);
    const fuId = fuList.body.items[0].id;

    const badComplete = await request(app)
      .post(`/api/follow-ups/${fuId}/complete`)
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({ activityType: 'Phone Call', outcomeDescription: '' });
    expect(badComplete.status).toBe(400);

    const goodComplete = await request(app)
      .post(`/api/follow-ups/${fuId}/complete`)
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({
        activityType: 'Phone Call',
        outcomeDescription: 'Spoke with Ankit; requested formal pricing quote.',
      });
    expect(goodComplete.status).toBe(200);
    expect(goodComplete.body.followUp.status).toBe('COMPLETED');
    expect(goodComplete.body.followUp.completion_activity_id).toBeTruthy();
  });

  it('separates lead generation credit from deal closure credit when Admin reassigns & closes', async () => {
    const reassign = await request(app)
      .post(`/api/leads/${atharvLeadId}/assign`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({ assignedTo: seeded.rohanId, reason: 'Founder closing enterprise deal' });
    expect(reassign.status).toBe(200);

    const wonRes = await request(app)
      .patch(`/api/leads/${atharvLeadId}/stage`)
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({ stageSlug: 'won', dealValue: 75000 });
    expect(wonRes.status).toBe(200);

    const perfRes = await request(app)
      .get('/api/analytics/performance')
      .set('Authorization', `Bearer ${rohanToken}`);
    expect(perfRes.status).toBe(200);

    const atharvPerf = perfRes.body.employees.find(
      (e: { user: { name: string } }) => e.user.name === 'Atharv'
    );
    const rohanPerf = perfRes.body.employees.find(
      (e: { user: { name: string } }) => e.user.name === 'Rohan Shukla'
    );

    expect(atharvPerf.leadsGeneratedBy.totalLeadsAdded).toBe(1);
    expect(atharvPerf.dealsClosedBy.dealsWon).toBe(0);
    expect(rohanPerf.dealsClosedBy.dealsWon).toBe(1);
    expect(rohanPerf.dealsClosedBy.totalWonDealValue).toBe(75000);
  });
});

describe('Bulk CSV / Excel Lead Import', () => {
  it('serves CSV & Excel templates and imports valid leads while skipping duplicates & errors', async () => {
    const csvTpl = await request(app)
      .get('/api/leads/import/template?format=csv')
      .set('Authorization', `Bearer ${atharvToken}`);
    expect(csvTpl.status).toBe(200);
    expect(csvTpl.text).toContain('Business Name');

    const xlsxTpl = await request(app)
      .get('/api/leads/import/template?format=xlsx')
      .set('Authorization', `Bearer ${atharvToken}`);
    expect(xlsxTpl.status).toBe(200);

    const csvContent = [
      'Business Name,Contact Person,Phone Number,Email,Lead Source,Service Required,Estimated Budget,Assigned Employee Email',
      'Bhopal Pharma Corp,Amit Jain,+91 99887 76655,amit@bhopalpharma.in,Google Maps,Business Website,70000,rohan@techlifa.com',
      'Duplicate Existing,Dup Person,9826099999,dup@test.in,LinkedIn,Web Application,50000,',
      'Malwa Textiles,Ritu Goyal,+91 91234 56789,ritu@malwatextiles.in,Instagram,E-commerce Website,125000,',
      'Intra File Dup,Same Phone,09123456789,other@malwa.in,Facebook,Business Website,40000,',
      'Incomplete Lead Row,No Phone,,nophone@lead.in,Other,Other,10000,',
    ].join('\r\n');

    const fileBase64 = Buffer.from(csvContent, 'utf8').toString('base64');

    // Dry run preview
    const previewRes = await request(app)
      .post('/api/leads/import')
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({ fileName: 'batch.csv', fileBase64, dryRun: true });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.summary).toEqual({
      totalRows: 5,
      validCount: 3,
      duplicateCount: 2,
      errorCount: 0,
    });

    // Commit import as Atharv (even though row 1 had rohan@techlifa.com, employee ownership must stay Atharv!)
    const commitRes = await request(app)
      .post('/api/leads/import')
      .set('Authorization', `Bearer ${atharvToken}`)
      .send({ fileName: 'batch.csv', fileBase64, dryRun: false });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.importedCount).toBe(3);
    expect(commitRes.body.leadCodes).toEqual(['TL-00003', 'TL-00004', 'TL-00005']);

    const atharvLeads = await request(app)
      .get('/api/leads?search=Bhopal')
      .set('Authorization', `Bearer ${atharvToken}`);
    expect(atharvLeads.status).toBe(200);
    expect(atharvLeads.body.items[0].created_by_name).toBe('Atharv');
    expect(atharvLeads.body.items[0].assigned_to_name).toBe('Atharv');
  });

  it('auto-detects arbitrary Excel formats with title banner, fuzzy headers, and extra columns', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Indore Google Maps Export — Dec 2026'],
      ['Shop Title', 'Mob', 'Place', 'What they need', 'Google Rating'],
      ['Royal Sweets & Mart', 9827011223, 'Vijay Nagar, Indore', 'Shopify Store', '4.8 Stars'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const previewRes = await request(app)
      .post('/api/leads/import')
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({
        fileName: 'raw-maps-export.xlsx',
        fileBase64: xlsxBuf.toString('base64'),
        dryRun: true,
      });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.summary.validCount).toBe(1);
    expect(previewRes.body.rows[0].businessName).toBe('Royal Sweets & Mart');
    expect(previewRes.body.rows[0].serviceRequired).toBe('E-commerce Website');

    const commitRes = await request(app)
      .post('/api/leads/import')
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({
        fileName: 'raw-maps-export.xlsx',
        fileBase64: xlsxBuf.toString('base64'),
        dryRun: false,
        columnMapping: previewRes.body.mapping,
      });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.importedCount).toBe(1);

    const searchRes = await request(app)
      .get('/api/leads?search=Royal')
      .set('Authorization', `Bearer ${rohanToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.items[0].initial_notes).toContain('Google Rating: 4.8 Stars');
  });

  it('imports leads even when Business Name, Phone, or Email are missing or N/A without false duplicates', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Business Name', 'Phone', 'Email', 'Location'],
      ['', 'N/A', 'contact1@studio.in', 'Indore'],
      ['', '', '-', 'Bhopal'],
      ['Only Name Cafe', '', 'N/A', ''],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const commitRes = await request(app)
      .post('/api/leads/import')
      .set('Authorization', `Bearer ${rohanToken}`)
      .send({
        fileName: 'incomplete-leads.xlsx',
        fileBase64: xlsxBuf.toString('base64'),
        dryRun: false,
      });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.importedCount).toBe(3);
    expect(commitRes.body.rows[0].businessName).toBe('contact1');
    expect(commitRes.body.rows[1].businessName).toBe('Lead (Bhopal)');
    expect(commitRes.body.rows[2].businessName).toBe('Only Name Cafe');
  });
});
