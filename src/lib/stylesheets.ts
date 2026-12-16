/**
 * The stylesheets of the original app (feasibility-earth-app/static/css), served unchanged from public/static/css.
 * Pages ask for them by name, in the order the original template linked them, so the cascade is identical.
 */
export const STYLESHEETS = {
  fonts: "/static/css/fonts.css",
  brand: "/static/css/brand.css",
  login: "/static/css/login.css",
  /** This app's own (not a backend copy): the co2.expert look of the sign-in pages, scoped to .auth-split. */
  auth: "/static/css/auth.css",
  /** This app's own: the signed-in client pages' frame and the overview (banner, side card, tiles, charts). */
  dashboard: "/static/css/dashboard.css",
  order: "/static/css/order.css",
  orderAdmin: "/static/css/order_admin.css",
  main: "/static/css/main.css",
  sidebar: "/static/css/sidebar.css",
  projectList: "/static/css/project_list.css",
  project: "/static/css/project.css",
  submitProject: "/static/css/submit_project.css",
  newProjectForm: "/static/css/new_project_form.css",
  reportReview: "/static/css/report_review.css",
  adminSpeciesCatalog: "/static/css/admin_species_catalog.css",
} as const;

export type StylesheetName = keyof typeof STYLESHEETS;

/** The public pages' brand assets (fe_assets.html): fonts.css then brand.css. */
export const BRAND_SHEETS: readonly StylesheetName[] = ["fonts", "brand"];

/** The order and account pages' head (fe_head.html): the brand assets then order.css. */
export const ORDER_SHEETS: readonly StylesheetName[] = [...BRAND_SHEETS, "order"];

/** The signed-in client pages: the brand assets then this app's dashboard.css. */
export const DASHBOARD_SHEETS: readonly StylesheetName[] = [...BRAND_SHEETS, "dashboard"];

export function stylesheetHref(name: StylesheetName): string {
  return STYLESHEETS[name];
}
