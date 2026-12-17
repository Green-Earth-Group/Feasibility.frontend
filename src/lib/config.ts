/**
 * What the backend's pages got from its server settings (src/api/pages.py), read here from this app's env until
 * the backend exposes them through its API.
 */
export const SITE = {
  /** The backend can email sign-in links (its EMAIL_ENABLED on and templates approved). */
  signInLinks: process.env.NEXT_PUBLIC_SIGNIN_LINKS === "1",
  support: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "info@feasibility.earth",
  /** Feasibility.Earth's own policy, as the order form and the footer link to (ORDER_PRIVACY_URL). */
  privacyUrl: process.env.NEXT_PUBLIC_PRIVACY_URL || "https://www.feasibility.earth/privacy",
  /** The staff app (feasibility_admin_panel), on the backend's host. */
  adminUrl: process.env.NEXT_PUBLIC_ADMIN_URL || "https://apis.feasibility.earth/admin",
} as const;

/** The notices /login shows (LOGIN_NOTICES). */
export const LOGIN_NOTICES = ["order_linked", "staff", "signed_out"] as const;
export type LoginNotice = (typeof LOGIN_NOTICES)[number];

export function loginNotice(value: unknown): LoginNotice | null {
  return typeof value === "string" && (LOGIN_NOTICES as readonly string[]).includes(value) ? (value as LoginNotice) : null;
}
