import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreDb } from '../config/firebase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  generateReportData,
  ReportType,
  toCsvString,
  toExcelBuffer,
} from '../services/reportService.js';
import { asyncHandler } from '../utils/errors.js';

export const reportRouter = Router();

reportRouter.use(authenticate, requireRole('SUPER_ADMIN'));

const reportTypeSchema = z.enum([
  'daily_leads',
  'weekly_leads',
  'monthly_leads',
  'employee_performance',
  'source_wise',
  'conversion',
  'lost_leads',
  'follow_ups',
  'revenue',
]);

reportRouter.get(
  '/:type',
  asyncHandler(async (req, res) => {
    const type = reportTypeSchema.parse(req.params.type) as ReportType;
    const format = typeof req.query.format === 'string' ? req.query.format : 'json';

    const report = await generateReportData(getFirestoreDb(), req.user!, {
      type,
      datePreset: typeof req.query.datePreset === 'string' ? req.query.datePreset : 'all',
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
    });

    if (format === 'csv') {
      const csv = toCsvString(report.columns, report.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="techlifa-${type}.csv"`);
      res.send(csv);
      return;
    }

    if (format === 'xlsx') {
      const buf = await toExcelBuffer(report.title, report.columns, report.rows);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="techlifa-${type}.xlsx"`);
      res.send(buf);
      return;
    }

    res.json(report);
  })
);
