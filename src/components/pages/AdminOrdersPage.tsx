import { AdminShell, Links, WithDetail } from "@/components/admin/AdminShell";
import type { AdminOrdersData } from "@/components/admin/read";
import type { Identity } from "@/components/workspace/identity";

/** /admin/orders (templates/admin_orders.html): the order lists by tab, as the backend rendered them. */
export function AdminOrdersPage({ identity, data }: { identity: Identity; data: AdminOrdersData }) {
  const tab = data.tabs.find((t) => t.current)?.key ?? "";
  const t = data.table;
  return (
    <AdminShell
      identity={identity}
      path="/admin/orders"
      documentTitle="Orders · Feasibility.Earth admin"
      title="Orders"
      subtitle="Studies bought through Feasibility.Earth. Open an order to review, release, retry or correct it."
    >
      <nav className="ao-tabs" aria-label="Order lists">
        {data.tabs.map((x) => (
          <a key={x.key} className="ao-tab" href={x.href} aria-current={x.current ? "page" : undefined}>{x.label}</a>
        ))}
        {data.reviews && <a className="ao-tab" href={data.reviews.href}>{data.reviews.label}</a>}
      </nav>

      {data.note && <p className="ao-note" id="aoTabNote">{data.note}</p>}

      <div className="ao-table-wrap">
        {t.kind === "kept" && (
          <table className="ao-table">
            <thead>
              <tr>
                <th scope="col">Lead</th><th scope="col">Project</th><th scope="col">Method check</th><th scope="col">Country</th>
                <th scope="col">Area</th><th scope="col">Organisation</th><th scope="col">Contact</th><th scope="col">Order</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i}>
                  <td><strong><a href={r.leadUrl}>{r.ref}</a></strong><br />{r.date}{r.returning && <><br /><span className="ao-returning">Returning</span></>}</td>
                  <td>{r.projectName}<br /><span className="ao-detail">{r.declaredType}</span></td>
                  <td><WithDetail main={r.checkLabel} detail={r.checkDetail} /></td>
                  <td>{r.country}</td>
                  <td className="ao-nowrap">{r.area}</td>
                  <td>{r.organisation}</td>
                  <td><WithDetail main={r.contactName} detail={r.contactEmail} /></td>
                  <td>{r.orderState}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {t.kind === "leads" && (
          <table className="ao-table">
            <thead>
              <tr>
                <th scope="col">Order</th><th scope="col">Declared type</th><th scope="col">Method check</th><th scope="col">Country</th>
                <th scope="col">Area</th><th scope="col">Organisation</th><th scope="col">Contact</th><th scope="col">Deleted on</th><th scope="col">Links</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i}>
                  <td><strong><a href={r.orderUrl}>{r.ref}</a></strong><br />{r.date}</td>
                  <td>{r.declaredType}</td>
                  <td><WithDetail main={r.checkLabel} detail={r.checkDetail} /></td>
                  <td>{r.country}</td>
                  <td className="ao-nowrap">{r.area}</td>
                  <td>{r.organisation}</td>
                  <td><WithDetail main={r.contactName} detail={r.contactEmail} /></td>
                  <td className="ao-nowrap">{r.deletedOn}</td>
                  <Links links={r.links} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {t.kind === "orders" && (
          <table className="ao-table">
            <thead>
              <tr>
                <th scope="col">Order</th><th scope="col">Study</th><th scope="col">Amount or code</th><th scope="col">Organisation</th>
                <th scope="col">Country</th><th scope="col">Status</th><th scope="col">Fulfilment</th><th scope="col">Confirmed</th>
                <th scope="col">Expected by</th><th scope="col">Links</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i}>
                  <td><strong><a href={r.orderUrl}>{r.ref}</a></strong><br />{r.date}</td>
                  <td>{r.tier}</td>
                  <td>{r.amount}</td>
                  <td>{r.organisation}</td>
                  <td>{r.country}</td>
                  <td>{r.status}<br />{r.stage}</td>
                  <td>{r.fulfilment}</td>
                  <td>{r.confirmed}</td>
                  <td className={r.overdue ? "ao-overdue" : undefined}>{r.expectedBy}{r.overdue && " (overdue)"}</td>
                  <Links links={r.links} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {t.kind === "empty" && <p className="ao-empty">{t.message || (tab === "kept" ? "No leads kept yet." : "No orders in this list.")}</p>}
      </div>
    </AdminShell>
  );
}
