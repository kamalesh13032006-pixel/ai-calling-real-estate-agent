import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserProfile } from '../src/types';
import { db, type StoredUser } from './store';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionEntry {
  userId: string;
  expiresAt: number;
}

const activeSessions = new Map<string, SessionEntry>();

export function toUserProfile(u: StoredUser): UserProfile {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    created_at: u.created_at,
  };
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hashHex: string, saltHex: string): boolean {
  const expected = Buffer.from(hashHex, 'hex');
  const derived = crypto.scryptSync(password, saltHex, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function createSessionToken(userId: string): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${userId}.${nonce}`)
    .digest('hex');
  const token = `${nonce}.${signature}`;
  activeSessions.set(token, {
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function revokeSessionToken(token: string | null): void {
  if (token) {
    activeSessions.delete(token);
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function getAuthenticatedUser(req: Request): StoredUser | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const entry = activeSessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  const user = db.getState().users.find((u) => u.id === entry.userId);
  return user ?? null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}
