import { request, type BrowserContext } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * One sign-in per test account for the whole run, its cookies reused by every test: the backend allows 20 requests
 * a minute to /api/auth/ per address, which parallel tests signing in each time would pass. Saved under
 * test-results/ (git-ignored), never committed.
 */
export type AccountKind = "admin" | "customer";

const BACKEND = (process.env.BACKEND_URL ?? "http://localhost:8000").replace(/\/+$/, "");
const DIR = join(process.cwd(), "test-results", ".sessions");

export function account(kind: AccountKind) {
  return kind === "admin"
    ? { email: process.env.E2E_ADMIN_EMAIL ?? "", password: process.env.E2E_ADMIN_PASSWORD ?? "" }
    : { email: process.env.E2E_EMAIL ?? "", password: process.env.E2E_PASSWORD ?? "" };
}

export function hasAccount(kind: AccountKind): boolean {
  const a = account(kind);
  return !!(a.email && a.password);
}

const file = (kind: AccountKind) => join(DIR, `${kind}.json`);

export default async function globalSetup() {
  mkdirSync(DIR, { recursive: true });
  for (const kind of ["admin", "customer"] as const) {
    if (!hasAccount(kind)) continue;
    const ctx = await request.newContext();
    const res = await ctx.post(`${BACKEND}/api/auth/login`, { data: account(kind), headers: { Origin: BACKEND } });
    if (!res.ok()) throw new Error(`e2e: the ${kind} test account could not sign in (${res.status()})`);
    await ctx.storageState({ path: file(kind) });
    await ctx.dispose();
  }
}

/** Signs the context in as the account (cookies belong to the host, so both apps see the sign-in). */
export async function signIn(context: BrowserContext, kind: AccountKind) {
  if (!existsSync(file(kind))) throw new Error(`e2e: no session for ${kind}; set its E2E_* variables`);
  const state = JSON.parse(readFileSync(file(kind), "utf8"));
  await context.addCookies(state.cookies);
}

/** A sign-in of its own, for a test that signs out (which ends the session it used). */
export async function freshSignIn(context: BrowserContext, kind: AccountKind) {
  const res = await context.request.post(`${BACKEND}/api/auth/login`, { data: account(kind), headers: { Origin: BACKEND } });
  if (!res.ok()) throw new Error(`e2e: ${kind} sign-in failed (${res.status()})`);
}
