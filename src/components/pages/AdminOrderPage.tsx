"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- the admin pages may still be the backend's: full loads */

import { AdminShell } from "@/components/admin/AdminShell";
import type { AdminOrderHead } from "@/components/admin/read";
import { OrderAdminPanel } from "@/components/project/panels/OrderAdminPanel";
import type { OrderAdminData } from "@/components/project/panels/read";
import type { Identity } from "@/components/workspace/identity";

/** /admin/orders/{id} (templates/admin_order.html + static/js/order_admin.js): one order's "Customer order" panel. */
export function AdminOrderPage({ identity, head, panel, fetcher }: { identity: Identity; head: AdminOrderHead; panel: OrderAdminData; fetcher?: typeof fetch }) {
  return (
    <AdminShell
      identity={identity}
      path="/admin/orders"
      documentTitle={`${head.ref} · Orders · Feasibility.Earth admin`}
      title={`Order ${head.ref}`}
      subtitle="Review, release, retry or correct this order."
    >
      <p className="ao-order-links">
        <a href="/admin/orders">All orders</a> ·{" "}
        {head.projectUrl ? <a href={head.projectUrl}>Open the project</a> : head.noProject || "No project yet"}
      </p>
      <OrderAdminPanel data={panel} fetcher={fetcher} />
    </AdminShell>
  );
}
