import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../generated/prisma/enums.js';

export interface JwtTokenPayload {
  sub: string;
  userId: string;
  role: UserRole;
}

export function signAccessToken(payload: JwtTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: '1d' });
}

export function signRefreshToken(payload: JwtTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: '30d' });
}

export function verifyAccessToken(token: string): JwtTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtTokenPayload;
}

export function verifyRefreshToken(token: string): JwtTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtTokenPayload;
}