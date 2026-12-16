import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'User ID or phone number is required'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1, 'Refresh token is required'),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'User ID or Student Code is required'),
  phone: z.string().trim().min(1, 'Phone number is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters long'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;