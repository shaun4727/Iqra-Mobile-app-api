import { Router, type NextFunction, type Request, type Response } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
} from './auth.schema.js';
import {
  AuthError,
  getCurrentUserProfile,
  loginUser,
  refreshAccessToken,
  resetUserPassword,
} from './auth.service.js';

export const authRouter = Router();

authRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await loginUser(parsed.data);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
      return;
    }
    next(err);
  }
});

authRouter.post(
  '/forgot-password',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const result = await resetUserPassword(parsed.data);
      res.status(200).json({
        success: true,
        message:
          'Password has been reset successfully. You can now log in with your new password.',
        data: result,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({
          success: false,
          message: err.message,
        });
        return;
      }
      next(err);
    }
  },
);

authRouter.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = refreshTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = await refreshAccessToken(parsed.data.refreshToken);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
      return;
    }
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await getCurrentUserProfile(req.user!.id);
    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
      return;
    }
    next(err);
  }
});