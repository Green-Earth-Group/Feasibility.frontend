"use client";

import { useCallback, useEffect, useState } from "react";
import { OrderFrame } from "./OrderFrame";
import { OrderWizard, type WizardStart } from "./OrderStartView";
import { NoticeCard } from "./OrderStepView";
import { draftValues, readOrderForm, type OrderFormData } from "@/lib/orderForm";
import { type Notice, readPage } from "@/lib/orderStep";

/**
 * /order/{id}/details: "Your details", step 3 of an order started on the short step 1. It asks every question step 1
 * did not ask (the project's description, scale and impact, land and rights, the organisation, anything else), in the
 * console's design, with the order wizard of step 1 (OrderStartView) in its "details" part.
 *
 * The backend decides (GET /api/order/{id}/details/page, the same decision as its own page):
 * - the form: only for the browser that may save the order (its draft cookie, and for an account's order that
 *   account);
 * - "step": the method is not confirmed yet, back to step 2;
 * - "owner": the order is paid, its page in the account;
 * - otherwise the same notice as step 2 ("missing" for anyone else, "closed", "paid").
 * Saved details are refilled from the order (GET /api/order/{id}/draft). The answers go to POST /api/intake/submit
 * with form_part=details and the order, then on to the study (/order/{id}#study).
 *
 * ISO/IEC 27001:2022 A.5.15 / A.8.3 (the backend's access decision, nothing of the order otherwise), A.8.28; GDPR
 * Art. 5(1)(c) and Art. 25: only the questions the order still needs; nothing kept in the browser.
 */
export interface OrderDetailsViewProps {
  publicId: string;
  signedIn: boolean;
  menu?: "client" | "customer";
  support: string;
  privacyUrl: string;
  /** For tests. */
  fetcher?: typeof fetch;
  navigate?: (url: string) => void;
}

const TEXT = {
  load: "Your details did not load. Check your connection and reload the page.",
  tooMany: "Too many attempts from this network. Please try again later.",
} as const;

type Loaded = { kind: "form"; form: OrderFormData; start?: WizardStart } | { kind: "notice"; notice: Notice };

/** Where the backend sends this page on: step 2 of this order, or the order's page in the account. Nothing else. */
export function detailsGoTo(to: unknown, publicId: string): string | null {
  if (typeof to !== "string") return null;
  const id = encodeURIComponent(publicId);
  return to === `/order/${id}` || to === `/account/orders/${id}` ? to : null;
}

async function getJson(fetcher: typeof fetch, path: string): Promise<{ status: number; body: unknown }> {
  const response = await fetcher(path, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

export function OrderDetailsView({ publicId, signedIn, menu = "customer", support, privacyUrl, fetcher, navigate }: OrderDetailsViewProps) {
  const doFetch = fetcher ?? fetch;
  const go = useCallback((url: string) => (navigate ?? ((u: string) => window.location.assign(u)))(url), [navigate]);
  const base = `/api/order/${encodeURIComponent(publicId)}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      const { status, body } = await getJson(doFetch, `${base}/details/page`);
      if (!live) return;
      const d = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
      if (d.state === "form") {
        const form = readOrderForm({ ...d, orders_open: true });
        let start: WizardStart | undefined;
        if (form.recap?.saved) {
          const draft = await getJson(doFetch, `${base}/draft`).catch(() => null);
          if (!live) return;
          if (draft?.status === 200) start = draftValues(form, draft.body);
        }
        setLoaded({ kind: "form", form, start });
        return;
      }
      if (d.state === "step" || d.state === "owner") {
        const to = detailsGoTo(d.to, publicId);
        if (to) {
          go(to);
          return;
        }
      }
      const read = readPage(body);
      if (read?.state === "notice") setLoaded({ kind: "notice", notice: read.notice });
      else setLoadError(status === 429 ? TEXT.tooMany : TEXT.load);
    })().catch(() => live && setLoadError(TEXT.load));
    return () => {
      live = false;
    };
  }, [base, doFetch, go, publicId]);

  let content;
  if (loaded?.kind === "form") content = <OrderWizard form={loaded.form} fetcher={doFetch} navigate={navigate} start={loaded.start} />;
  else if (loaded?.kind === "notice") content = <NoticeCard notice={loaded.notice} base={base} fetcher={doFetch} />;
  else
    content = (
      <div className="dash-head">
        <h1 className="dash-title">Your details</h1>
        {loadError ? (
          <p className="dash-form-alert" role="alert">
            {loadError}
          </p>
        ) : (
          <p className="dash-sub" role="status">
            Loading your details…
          </p>
        )}
      </div>
    );

  return (
    <OrderFrame signedIn={signedIn} menu={menu} current="/account/orders" page="Your details" back={`/order/${encodeURIComponent(publicId)}/details`} support={support} privacyUrl={privacyUrl} fetcher={fetcher}>
      {content}
    </OrderFrame>
  );
}
