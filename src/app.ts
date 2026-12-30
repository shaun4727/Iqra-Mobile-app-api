import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { academicRouter } from './modules/academic/academic.route.js';
import { admissionsRouter } from './modules/admissions/admissions.route.js';
import { attendanceRouter } from './modules/attendance/attendance.route.js';
import { authRouter } from './modules/auth/auth.route.js';
import { dashboardRouter } from './modules/dashboard/dashboard.route.js';
import { examRouter } from './modules/exams/exam.route.js';
import { feesRouter } from './modules/fees/fees.route.js';
import { routineRouter } from './modules/routines/routine.route.js';
import { settingsRouter } from './modules/settings/settings.route.js';
import { smsRouter } from './modules/sms/sms.route.js';
import studentRoutes from './modules/students/student.route.js';
import { studentImportRouter } from './modules/students/students.import.routes.js';
import { teachersDirectoryRouter, teachersRouter } from './modules/teachers/teachers.route.js';
import { AppError } from './utils/app-error.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'iqra-school-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/teachers', teachersRouter);
  app.use('/api/academic', academicRouter);
  app.use('/api/admissions', admissionsRouter);
  app.use('/api', feesRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/routines', routineRouter);
  app.use('/api/exams', examRouter);
  app.use('/api/sms', smsRouter);
  app.use('/api/students', studentRoutes);
  app.use('/api/students', studentImportRouter);
  app.use('/api/teachers/directory', teachersDirectoryRouter);
  app.use('/api/teachers', teachersRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: 'Route not found',
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
        ...(err.errors ? { errors: err.errors } : {}),
      });
      return;
    }

    if (typeof err === 'object' && err !== null && 'code' in err) {
      const prismaErr = err as { code?: string };
      if (prismaErr.code === 'P2002') {
        res.status(409).json({
          success: false,
          message: 'A record with this unique value already exists.',
        });
        return;
      }
      if (prismaErr.code === 'P2025') {
        res.status(404).json({
          success: false,
          message: 'Requested record was not found.',
        });
        return;
      }
    }

    console.error('Unhandled error:', err);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  });

  return app;
}