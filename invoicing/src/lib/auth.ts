import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { getSettings } from '@/lib/service';

const COOKIE = 'session';
const MAX_AGE_S = 60 * 60 * 24 * 14;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

async function secret(): Promise<string> {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const s = await getSettings();
  if (s.sessionSecret) return s.sessionSecret;
  const generated = randomBytes(32).toString('hex');
  const db = await getDb();
  await db.update(schema.settings).set({ sessionSecret: generated }).where(eq(schema.settings.id, 1));
  return generated;
}

const sign = (payload: string, key: string) => createHmac('sha256', key).update(payload).digest('hex');

export async function createSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE_S);
  const h = await headers();
  const https = h.get('x-forwarded-proto') === 'https';
  (await cookies()).set(COOKIE, `${exp}.${sign(exp, await secret())}`, {
    httpOnly: true, sameSite: 'lax', secure: https, path: '/', maxAge: MAX_AGE_S,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function isAuthenticated(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const [exp, mac] = value.split('.');
  if (!exp || !mac || Number(exp) < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(exp, await secret()), 'hex');
  const actual = Buffer.from(mac, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Guards pages and server actions. Call it at the top of every one of them. */
export async function requireAuth() {
  const s = await getSettings();
  if (!s.passwordHash) redirect('/setup');
  if (!(await isAuthenticated())) redirect('/login');
}

// Simple in-memory brute-force limiter: 5 failed attempts per 15 minutes.
const attempts: number[] = [];
export function loginAllowed(): boolean {
  const cutoff = Date.now() - 15 * 60_000;
  while (attempts.length && attempts[0] < cutoff) attempts.shift();
  return attempts.length < 5;
}
export function recordFailedLogin() {
  attempts.push(Date.now());
}
