import { expect, type Page } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/** Admin SDK against the Auth emulator only; refuses to run anywhere else. */
function adminAuth() {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  if (!getApps().length) initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID ?? 'demo-portfolio' });
  return getAuth();
}

/** Signs in through the emulator-only form. With `admin`, grants the owner claim and signs in again. */
export async function signIn(page: Page, email: string, admin = true) {
  await page.goto('/cms');
  await page.getByLabel('Emulator email').fill(email);
  await page.getByRole('button', { name: 'Emulator sign-in' }).click();
  await expect(page.getByText(/is not the owner|Everything on your portfolio/)).toBeVisible();
  if (!admin) return;
  if (await page.getByText('is not the owner').count()) {
    const auth = adminAuth();
    await auth.setCustomUserClaims((await auth.getUserByEmail(email)).uid, { admin: true });
    await page.getByLabel('Emulator email').fill(email);
    await page.getByRole('button', { name: 'Emulator sign-in' }).click();
  }
  await expect(page.locator('.c-hello')).toBeVisible();
}

/**
 * Clears rate-limit counters in the database the app under test uses (local dev or the CI
 * service), so repeated runs do not hit the 5-per-hour contact limit. Refuses production.
 */
export async function resetRateLimits() {
  const nextEnv = await import('@next/env');
  (nextEnv.loadEnvConfig ?? nextEnv.default.loadEnvConfig)(process.cwd());
  const uri = process.env.MONGODB_URI;
  const db = process.env.MONGODB_DB ?? '';
  if (!uri || db.includes('prod')) throw new Error('e2e refuses to touch a production database');
  const { MongoClient } = await import('mongodb');
  const c = new MongoClient(uri);
  try {
    await c.db(db).collection('rate_limits').deleteMany({});
  } finally {
    await c.close();
  }
}

export const skipLoader = (page: Page) =>
  page.addInitScript(() => {
    let seen = false;
    const stopAt = Date.now() + 15_000;
    const timer = window.setInterval(() => {
      const overlay = document.querySelector<HTMLElement>('.ld-overlay');
      if (overlay) {
        seen = true;
        overlay.click();
      } else if (seen || Date.now() >= stopAt) {
        window.clearInterval(timer);
      }
    }, 50);
  });
