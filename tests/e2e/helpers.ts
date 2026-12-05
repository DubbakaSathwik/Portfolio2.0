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
