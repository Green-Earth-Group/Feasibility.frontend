import type { HTMLElement, Node } from "node-html-parser";
import { attr, text } from "@/lib/api/backendPage";

/**
 * The admin order pages as the backend renders them (templates/admin_orders.html, admin_reviews.html, admin_lead.html,
 * admin_order.html; src/api/order_pages.py): the values are read back from its HTML, cell by cell. Nothing is
 * computed here: every label, date and link is the backend's.
 */
export interface Link {
  href: string;
  label: string;
  /** The Stripe Dashboard links open in a new tab (target="_blank" rel="noopener"). */
  external: boolean;
}

export interface Tab {
  key: string;
  label: string;
  href: string;
  current: boolean;
}

/** A row of the order tables (attention, ready, analysing, unconfirmed, released, abandoned). */
export interface OrderRow {
  ref: string;
  orderUrl: string;
  date: string;
  tier: string;
  amount: string;
  organisation: string;
  country: string;
  status: string;
  stage: string;
  fulfilment: string;
  confirmed: string;
  expectedBy: string;
  overdue: boolean;
  links: Link[];
}

/** A row of "Not supported / clarify" (the method check's leads). */
export interface LeadRow {
  ref: string;
  orderUrl: string;
  date: string;
  declaredType: string;
  checkLabel: string;
  checkDetail: string;
  country: string;
  area: string;
  organisation: string;
  contactName: string;
  contactEmail: string;
  deletedOn: string;
  links: Link[];
}

/** A row of "Kept leads". */
export interface KeptRow {
  ref: string;
  leadUrl: string;
  date: string;
  returning: boolean;
  projectName: string;
  declaredType: string;
  checkLabel: string;
  checkDetail: string;
  country: string;
  area: string;
  organisation: string;
  contactName: string;
  contactEmail: string;
  orderState: string;
}

export type OrdersTable =
  | { kind: "orders"; rows: OrderRow[] }
  | { kind: "leads"; rows: LeadRow[] }
  | { kind: "kept"; rows: KeptRow[] }
  | { kind: "empty"; message: string };

export interface AdminOrdersData {
  tabs: Tab[];
  /** The Reviews tab after the order lists. */
  reviews: Link | null;
  note: string;
  table: OrdersTable;
}

const isEl = (n: Node): n is HTMLElement => n.nodeType === 1;

/** A cell's lines, split at its <br />, each as text. */
export function lines(td: HTMLElement | null | undefined): string[] {
  if (!td) return [];
  const out: string[] = [""];
  for (const n of td.childNodes) {
    if (isEl(n) && n.tagName === "BR") out.push("");
    else out[out.length - 1] += n.textContent;
  }
  return out.map((l) => l.replace(/\s+/g, " ").trim());
}

const cells = (tr: HTMLElement) => tr.querySelectorAll("td");
const detail = (td: HTMLElement | undefined) => text(td?.querySelector(".ao-detail"));
const links = (td: HTMLElement | undefined): Link[] =>
  (td?.querySelectorAll("a") ?? []).map((a) => ({ href: attr(a, "href"), label: text(a), external: attr(a, "target") === "_blank" }));
const first = (td: HTMLElement | undefined) => lines(td)[0] ?? "";

function readOrderRow(tr: HTMLElement): OrderRow {
  const td = cells(tr);
  const a = td[0]?.querySelector("a");
  const status = lines(td[5]);
  const overdue = !!td[8]?.classList.contains("ao-overdue");
  return {
    ref: text(a),
    orderUrl: attr(a, "href"),
    date: lines(td[0])[1] ?? "",
    tier: text(td[1]),
    amount: text(td[2]),
    organisation: text(td[3]),
    country: text(td[4]),
    status: status[0] ?? "",
    stage: status[1] ?? "",
    fulfilment: text(td[6]),
    confirmed: text(td[7]),
    expectedBy: overdue ? text(td[8]).replace(/ \(overdue\)$/, "") : text(td[8]),
    overdue,
    links: links(td[9]),
  };
}

function readLeadRow(tr: HTMLElement): LeadRow {
  const td = cells(tr);
  const a = td[0]?.querySelector("a");
  return {
    ref: text(a),
    orderUrl: attr(a, "href"),
    date: lines(td[0])[1] ?? "",
    declaredType: text(td[1]),
    checkLabel: first(td[2]),
    checkDetail: detail(td[2]),
    country: text(td[3]),
    area: text(td[4]),
    organisation: text(td[5]),
    contactName: first(td[6]),
    contactEmail: detail(td[6]),
    deletedOn: text(td[7]),
    links: links(td[8]),
  };
}

function readKeptRow(tr: HTMLElement): KeptRow {
  const td = cells(tr);
  const a = td[0]?.querySelector("a");
  return {
    ref: text(a),
    leadUrl: attr(a, "href"),
    date: lines(td[0])[1] ?? "",
    returning: !!td[0]?.querySelector(".ao-returning"),
    projectName: first(td[1]),
    declaredType: detail(td[1]),
    checkLabel: first(td[2]),
    checkDetail: detail(td[2]),
    country: text(td[3]),
    area: text(td[4]),
    organisation: text(td[5]),
    contactName: first(td[6]),
    contactEmail: detail(td[6]),
    orderState: text(td[7]),
  };
}

const bodyRows = (table: HTMLElement | null | undefined) => table?.querySelectorAll("tbody > tr") ?? [];

/** /admin/orders?tab=…: the tabs, the tab's note and its table (which one the template chose, by its first headers). */
export function readAdminOrders(root: HTMLElement): AdminOrdersData {
  const nav = root.querySelector(".ao-tabs");
  const all = nav?.querySelectorAll("a.ao-tab") ?? [];
  const tabs: Tab[] = all
    .filter((a) => attr(a, "href").startsWith("/admin/orders?tab="))
    .map((a) => ({ key: attr(a, "href").slice("/admin/orders?tab=".length), label: text(a), href: attr(a, "href"), current: attr(a, "aria-current") === "page" }));
  const rev = all.find((a) => !attr(a, "href").startsWith("/admin/orders?tab="));
  const wrap = root.querySelector(".ao-table-wrap");
  const table = wrap?.querySelector("table.ao-table");
  const heads = table?.querySelectorAll("thead th").map(text) ?? [];
  let t: OrdersTable;
  if (!table) t = { kind: "empty", message: text(wrap?.querySelector(".ao-empty")) };
  else if (heads[0] === "Lead") t = { kind: "kept", rows: bodyRows(table).map(readKeptRow) };
  else if (heads[1] === "Declared type") t = { kind: "leads", rows: bodyRows(table).map(readLeadRow) };
  else t = { kind: "orders", rows: bodyRows(table).map(readOrderRow) };
  return {
    tabs,
    reviews: rev ? { href: attr(rev, "href"), label: text(rev), external: false } : null,
    note: text(root.querySelector("#aoTabNote")),
    table: t,
  };
}

/** /admin/reviews: the orders ready for review and the RFP reports waiting for internal approval. */
export interface ReviewOrderRow {
  ref: string;
  orderUrl: string;
  date: string;
  tier: string;
  projectName: string;
  country: string;
  expectedBy: string;
  overdue: boolean;
  links: Link[];
}

export interface RfpRow {
  projectName: string;
  date: string;
  country: string;
  area: string;
  status: string;
  needsDecision: string;
  edited: string;
  links: Link[];
}

export interface AdminReviewsData {
  orders: ReviewOrderRow[];
  ordersEmpty: string;
  rfpNote: string;
  rfp: RfpRow[];
  rfpEmpty: string;
}

export function readAdminReviews(root: HTMLElement): AdminReviewsData {
  const [ordersWrap, rfpWrap] = root.querySelectorAll(".ao-table-wrap");
  const orders = bodyRows(ordersWrap?.querySelector("table")).map((tr): ReviewOrderRow => {
    const td = cells(tr);
    const a = td[0]?.querySelector("a");
    const overdue = !!td[4]?.classList.contains("ao-overdue");
    return {
      ref: text(a),
      orderUrl: attr(a, "href"),
      date: lines(td[0])[1] ?? "",
      tier: text(td[1]),
      projectName: text(td[2]),
      country: text(td[3]),
      expectedBy: overdue ? text(td[4]).replace(/ \(overdue\)$/, "") : text(td[4]),
      overdue,
      links: links(td[5]),
    };
  });
  const rfp = bodyRows(rfpWrap?.querySelector("table")).map((tr): RfpRow => {
    const td = cells(tr);
    return {
      projectName: text(td[0]?.querySelector("strong")),
      date: lines(td[0])[1] ?? "",
      country: text(td[1]),
      area: text(td[2]),
      status: first(td[3]),
      needsDecision: detail(td[3]),
      edited: text(td[4]),
      links: links(td[5]),
    };
  });
  return {
    orders,
    ordersEmpty: text(ordersWrap?.querySelector(".ao-empty")),
    rfpNote: text(root.querySelector("#aoRfpTitle + .ao-note")) || text(root.querySelectorAll("p.ao-note")[0]),
    rfp,
    rfpEmpty: text(rfpWrap?.querySelector(".ao-empty")),
  };
}

/** /admin/orders/{id}: the heading's reference and the project link (the panel itself: readOrderAdmin). */
export interface AdminOrderHead {
  ref: string;
  projectUrl: string;
  /** "No project yet" when there is none. */
  noProject: string;
}

export function readAdminOrderHead(root: HTMLElement): AdminOrderHead {
  const p = root.querySelector(".ao-order-links");
  const project = p?.querySelectorAll("a").find((a) => attr(a, "href") !== "/admin/orders");
  return {
    ref: text(root.querySelector(".topbar-left h1")).replace(/^Order /, ""),
    projectUrl: attr(project, "href"),
    noProject: project ? "" : (lines(p)[0] ?? "").replace(/^All orders ·\s*/, ""),
  };
}

/** /admin/leads/{id}: one kept lead. */
export interface Submission {
  href: string;
  ref: string;
  /** The rest of the line after the reference, as rendered (" · date · project · verdict · status"). */
  rest: string;
}

export interface AdminLeadData {
  leadId: string;
  ref: string;
  orderUrl: string;
  /** Without an order: "The draft was deleted; the lead stays". */
  noOrder: string;
  chip: string;
  /** The two fact lists, term and value, in order; descClass for the "Described as" value. */
  facts: Array<Array<{ term: string; value: string; className: string }>>;
  earlier: Submission[];
  earlierNone: string;
  later: Submission[];
}

function readSubmissions(ul: HTMLElement | null | undefined): Submission[] {
  return (ul?.querySelectorAll("li") ?? []).map((li) => {
    const a = li.querySelector("a");
    const all = li.textContent.replace(/\s+/g, " ").trim();
    const ref = text(a);
    return { href: attr(a, "href"), ref, rest: all.slice(all.indexOf(ref) + ref.length) };
  });
}

export function readAdminLead(root: HTMLElement): AdminLeadData | null {
  const panel = root.querySelector("#leadAdmin");
  if (!panel) return null;
  const p = root.querySelector(".ao-order-links");
  const order = p?.querySelectorAll("a").find((a) => !attr(a, "href").startsWith("/admin/orders?tab="));
  const subs = panel.querySelector(".oa-submissions");
  const lists = subs?.querySelectorAll("ul.oa-earlier") ?? [];
  const laterHead = subs?.querySelectorAll("h3").find((h) => h.id !== "leadEarlierTitle");
  // The first list is the earlier one unless there is none ("None: …" in its place) and only a later list follows.
  const earlierNone = text(subs?.querySelector("p.oa-note"));
  const earlierUl = earlierNone ? undefined : lists[0];
  const laterUl = laterHead ? lists[lists.length - 1] : undefined;
  return {
    leadId: attr(panel, "data-lead-id"),
    ref: attr(panel, "data-ref"),
    orderUrl: attr(order, "href"),
    noOrder: order ? "" : (lines(p)[0] ?? "").replace(/^All kept leads ·\s*/, ""),
    chip: text(panel.querySelector(".oa-head .oa-chip")),
    facts: panel.querySelectorAll(".oa-grid > dl.oa-facts").map((dl) =>
      dl.querySelectorAll("dt").map((dt) => {
        const dd = dt.nextElementSibling;
        return { term: text(dt), value: text(dd), className: attr(dd, "class") };
      }),
    ),
    earlier: readSubmissions(earlierUl),
    earlierNone,
    later: readSubmissions(laterUl),
  };
}
