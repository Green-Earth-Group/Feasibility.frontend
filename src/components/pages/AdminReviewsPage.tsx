/* eslint-disable @next/next/no-html-link-for-pages -- the admin pages may still be the backend's: full loads */
import { AdminShell, Links } from "@/components/admin/AdminShell";
import type { AdminReviewsData } from "@/components/admin/read";
import type { Identity } from "@/components/workspace/identity";

/** /admin/reviews (templates/admin_reviews.html): orders ready for review and RFP reports waiting for approval. */
export function AdminReviewsPage({ identity, data }: { identity: Identity; data: AdminReviewsData }) {
  return (
    <AdminShell
      identity={identity}
      path="/admin/reviews"
      documentTitle="Reviews · Feasibility.Earth admin"
      title="Reviews"
      subtitle="Reports waiting for Green Earth's review: customer orders, and RFP submissions approved internally."
    >
      <nav className="ao-tabs" aria-label="Order lists">
        <a className="ao-tab" href="/admin/orders">Orders</a>
        <a className="ao-tab" href="/admin/reviews" aria-current="page">Reviews</a>
      </nav>

      <h2 className="ao-heading" id="aoOrdersTitle">Customer orders ready for review</h2>
      <div className="ao-table-wrap">
        {data.orders.length ? (
          <table className="ao-table" aria-labelledby="aoOrdersTitle">
            <thead>
              <tr>
                <th scope="col">Order</th><th scope="col">Study</th><th scope="col">Project</th>
                <th scope="col">Country</th><th scope="col">Expected by</th><th scope="col">Links</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((r, i) => (
                <tr key={i}>
                  <td><strong><a href={r.orderUrl}>{r.ref}</a></strong><br />{r.date}</td>
                  <td>{r.tier}</td>
                  <td>{r.projectName}</td>
                  <td>{r.country}</td>
                  <td className={r.overdue ? "ao-overdue" : undefined}>{r.expectedBy}{r.overdue && " (overdue)"}</td>
                  <Links links={r.links} />
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="ao-empty">{data.ordersEmpty || "No order is waiting for review."}</p>
        )}
      </div>

      <h2 className="ao-heading" id="aoRfpTitle">RFP reports, internal approval</h2>
      <p className="ao-note">{data.rfpNote}</p>
      <div className="ao-table-wrap">
        {data.rfp.length ? (
          <table className="ao-table" aria-labelledby="aoRfpTitle">
            <thead>
              <tr>
                <th scope="col">Project</th><th scope="col">Country</th><th scope="col">Area</th>
                <th scope="col">Status</th><th scope="col">Edited sections</th><th scope="col">Links</th>
              </tr>
            </thead>
            <tbody>
              {data.rfp.map((r, i) => (
                <tr key={i}>
                  <td><strong>{r.projectName}</strong><br />{r.date}</td>
                  <td>{r.country}</td>
                  <td className="ao-nowrap">{r.area}</td>
                  <td>{r.status}{r.needsDecision && <><br /><span className="ao-detail">{r.needsDecision}</span></>}</td>
                  <td>{r.edited}</td>
                  <Links links={r.links} />
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="ao-empty">{data.rfpEmpty || "No RFP report is waiting for approval."}</p>
        )}
      </div>
    </AdminShell>
  );
}
