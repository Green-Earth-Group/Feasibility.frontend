/**
 * The stylesheets of the original app (feasibility-earth-app/static/css), served unchanged from public/static/css.
 * Pages ask for them by name, in the order the original template linked them, so the cascade is identical.
 */
export const STYLESHEETS = {
  fonts: "/static/css/fonts.css",
  brand: "/static/css/brand.css",
  login: "/static/css/login.css",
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
  // Inline <style> blocks of the original templates, copied unchanged (scripts/extract-inline-styles.mjs).
  sidebarInline: "/static/css/inline/sidebar-1.css",
  userMenuInline: "/static/css/inline/user_menu-1.css",
  methodologyInline: "/static/css/inline/methodology-1.css",
  reportsInline: "/static/css/inline/reports-1.css",
  // Inline style="" attributes of the templates, as classes (this app's own, under public/static/css/ported).
  reportsPorted: "/static/css/ported/reports.css",
  toast: "/static/css/ported/toast.css",
  dashboardPorted: "/static/css/ported/dashboard.css",
  projectListPorted: "/static/css/ported/project_list.css",
  projectsInline: "/static/css/inline/projects-1.css",
  projectsPorted: "/static/css/ported/projects.css",
  projectInline: "/static/css/inline/project-1.css",
  projectPorted: "/static/css/ported/project.css",
  speciesCatalogPorted: "/static/css/ported/species_catalog.css",
  adminReviewPorted: "/static/css/ported/admin_review.css",
  reportPrintInline: "/static/css/inline/report_print-1.css",
  reportPrintPorted: "/static/css/ported/report_print.css",
  reportRender: "/static/css/ported/report_render.css",
  carbonCompareInline: "/static/css/inline/project_detail_carbon_compare-1.css",
} as const;

export type StylesheetName = keyof typeof STYLESHEETS;

/** The public pages' brand assets (fe_assets.html): fonts.css then brand.css. */
export const BRAND_SHEETS: readonly StylesheetName[] = ["fonts", "brand"];

/** The order and account pages' head (fe_head.html): the brand assets then order.css. */
export const ORDER_SHEETS: readonly StylesheetName[] = [...BRAND_SHEETS, "order"];

/** The workspace pages' head: fonts.css, main.css, sidebar.css (the page's own sheets follow). */
export const WORKSPACE_SHEETS: readonly StylesheetName[] = ["fonts", "main", "sidebar"];

export function stylesheetHref(name: StylesheetName): string {
  return STYLESHEETS[name];
}
