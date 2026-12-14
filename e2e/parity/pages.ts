/**
 * The pages the parity test compares: each ported page's path on this app and on the backend (the original,
 * server-rendered by feasibility-earth-app). Add a page here when it is ported.
 */
export interface ParityPage {
  /** Short name, used in file names and the report. */
  name: string;
  /** Path on both apps. */
  path: string;
  /** Template it replaces, for the report. */
  template: string;
  /** Signed in: as an admin (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD; admins see the order form while orders are closed) or a customer (E2E_EMAIL / E2E_PASSWORD). */
  auth?: "admin" | "customer";
}

export const PARITY_PAGES: ParityPage[] = [
  { name: "login", path: "/login", template: "templates/login.html" },
  { name: "login-staff-notice", path: "/login?notice=staff", template: "templates/login.html (notice=staff)" },
  { name: "login-signed-out", path: "/login?notice=signed_out", template: "templates/login.html (notice=signed_out)" },
  { name: "forgot-password", path: "/forgot-password", template: "templates/forgot_password.html" },
  { name: "reset-password-no-token", path: "/reset-password", template: "templates/reset_password.html (no token)" },
  { name: "link-incomplete", path: "/link", template: "templates/link.html (no token)" },
  { name: "link-invalid", path: "/link?t=parity-fake-token", template: "templates/link.html (unknown token)" },
  { name: "start-closed", path: "/", template: "templates/order_intake.html (orders closed)" },
  { name: "start-project", path: "/", template: "templates/order_intake.html (short step 1, admin)", auth: "admin" },
  { name: "methodology", path: "/methodology", template: "templates/methodology.html", auth: "admin" },
  { name: "dashboard", path: "/dashboard", template: "templates/dashboard.html", auth: "admin" },
  { name: "projects-list", path: "/projects-list", template: "templates/project_list.html", auth: "admin" },
  { name: "projects", path: "/projects", template: "templates/projects.html", auth: "admin" },
  { name: "reports", path: "/reports", template: "templates/reports.html", auth: "admin" },
  { name: "account-empty", path: "/account", template: "templates/account.html (no orders)", auth: "customer" },
  { name: "reset-password-form", path: "/reset-password#token=parity-fake-token", template: "templates/reset_password.html (with token)" },
];

export const VIEWPORTS = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

/** Share of differing pixels a page may have and still count as the same. */
export const MAX_DIFF_RATIO = 0.002;
