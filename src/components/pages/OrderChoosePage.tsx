"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { bindChooseForm, type ChooseFormOptions } from "@/components/order/chooseForm";
import { bindMethodCheck, type MethodCheckOptions } from "@/components/order/methodCheck";
import { OrderFrame } from "@/components/order/OrderFrame";
import { OrderSteps } from "@/components/order/OrderSteps";
import type { ChooseForm, ChooseView } from "@/components/order/orderPages";
import { ArrowIcon } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

/**
 * Step 2 of an order (templates/order_choose.html): "Choose your study", or "Method and study" with the live method
 * check above a study locked until the customer confirms a method (a split order: "Next: your details" instead).
 *
 * The page renders once from what the backend rendered and never again: the study form's behaviour
 * (chooseForm.ts, the original order.js) and the method check's (methodCheck.ts, order_method.js, on the live
 * socket) work on its DOM as the originals did, so the check can lock and unlock the form from outside. The method
 * check's section, "Next: your details" and the recap are the backend's own markup.
 */
export function OrderChoosePage({ view: v, deps }: { view: ChooseView; deps?: ChooseFormOptions & MethodCheckOptions }) {
  const formRef = useRef<HTMLFormElement>(null);
  const methodRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const offs: Array<() => void> = [];
    if (formRef.current) offs.push(bindChooseForm(formRef.current, deps));
    const section = methodRef.current?.querySelector<HTMLElement>("#methodCheck");
    if (section) offs.push(bindMethodCheck(section, deps));
    return () => offs.forEach((off) => off());
    // Bound once: the page never renders again (deps are the browser's own, or a test's).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <OrderFrame
      title={v.documentTitle}
      skip={v.skip}
      cta={v.cta}
      support={v.support}
      hero={
        <>
          <p className="fe-eyebrow">{v.eyebrow}</p>
          <h1 id="pageTitle">{v.title}</h1>
          <p className="fe-lede" id={v.lede.id || undefined} data-running={v.lede.running || undefined} data-done={v.lede.done || undefined}>
            {v.lede.text}
          </p>
        </>
      }
    >
      <div className="order-column">
        <OrderSteps steps={v.steps} current={v.current} />
        {v.cancelled && (
          <div className="fe-alert fe-alert-warn order-cancelled" role="status">
            {v.cancelled}
          </div>
        )}
        <div className="fe-card order-recap" dangerouslySetInnerHTML={{ __html: v.recapHtml }} />
        {v.methodHtml && <div ref={methodRef} dangerouslySetInnerHTML={{ __html: v.methodHtml }} />}
        {v.detailsNextHtml && <div dangerouslySetInnerHTML={{ __html: v.detailsNextHtml }} />}
        {v.form && <StudyForm form={v.form} formRef={formRef} />}
        <p className="order-note order-help">
          Questions? Write to <a href={`mailto:${v.support}`}>{v.support}</a> and quote <span className="order-ref">{v.ref}</span>.
        </p>
      </div>
    </OrderFrame>
  );
}

function StudyForm({ form: f, formRef }: { form: ChooseForm; formRef: React.RefObject<HTMLFormElement | null> }) {
  const body = (
    <>
      <fieldset className="order-section">
        <legend>
          <h2 id={f.method ? "studyTitle" : undefined} tabIndex={f.method ? -1 : undefined}>
            Your study
          </h2>
        </legend>
        <div className="order-tiers">
          {f.tiers.map((t) => (
            <label key={t.key} className={cx("order-tier", t.selected && "is-selected")} htmlFor={`tier-${t.key}`} data-tier={t.key}>
              <input
                type="radio"
                className="order-tier-input"
                id={`tier-${t.key}`}
                name="tier"
                value={t.key}
                data-amount={t.amount}
                data-label={t.label}
                aria-describedby="tier-error"
                defaultChecked={t.selected}
              />
              <span className="order-tier-head">
                <span className="order-tier-name">{t.label}</span>
                {t.recommended && (
                  <span className="fe-badge fe-badge-amber order-recommended" data-recommended="">
                    Recommended
                  </span>
                )}
              </span>
              <span className="order-tier-price">{t.price}</span>
              <span className="order-tier-text">{t.description}</span>
              <span className="order-tier-delivery">{t.delivery}</span>
            </label>
          ))}
        </div>
        <p className="fe-field-error" id="tier-error" hidden />
      </fieldset>

      <div className="fe-field order-code">
        <label htmlFor="codeInput">
          Have a code? <span className="order-optional">(optional)</span>
        </label>
        <div className="order-code-row">
          <input
            className="fe-input"
            type="text"
            id="codeInput"
            name="code"
            maxLength={32}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="characters"
            defaultValue={f.code}
            aria-describedby="codeStatus"
          />
          <button type="button" className="fe-btn fe-btn-outline" id="codeApply">
            Apply
          </button>
        </div>
        <p className="order-code-status" id="codeStatus" aria-live="polite" />
        <button type="button" className="fe-btn fe-btn-outline order-code-switch" id="codeSwitch" hidden />
      </div>

      <div className="order-confirms">
        <Confirm name="business_confirmation">
          <span>{f.business}</span>
        </Confirm>
        <Confirm name="terms_accepted">
          <span>
            I accept the{" "}
            <a href={f.termsUrl} target="_blank" rel="noopener">
              Feasibility.Earth Terms of Service<span className="fe-visually-hidden"> (opens in a new tab)</span>
            </a>
            .
          </span>
        </Confirm>
      </div>

      <div className="fe-alert fe-alert-error" id="chooseAlert" role="alert" tabIndex={-1} hidden />

      <div className="order-submit order-sticky">
        <button type="submit" className="fe-btn fe-btn-amber order-cta" id="payBtn">
          <span className="order-spinner" id="paySpinner" aria-hidden="true" hidden />
          <span id="payLabel">{f.payLabel}</span>
          <ArrowIcon />
        </button>
        <p className="order-micro">{f.microcopy}</p>
      </div>
    </>
  );
  return (
    <form
      ref={formRef}
      id="chooseForm"
      className="fe-card order-form order-choose"
      noValidate
      data-order={f.order}
      data-support={f.support}
      data-checkout-prefix={f.checkoutPrefix}
      data-method={f.method ? "required" : undefined}
      data-lock={f.lock || undefined}
      hidden={f.hidden}
    >
      {f.method ? (
        <fieldset className="order-study" id="studyFieldset" disabled={f.studyDisabled}>
          {f.studyLock && (
            <p className="order-study-lock" id="studyLock" hidden={f.studyLock.hidden}>
              {f.studyLock.text}
            </p>
          )}
          {body}
        </fieldset>
      ) : (
        body
      )}
    </form>
  );
}

function Confirm({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="fe-field" data-field={name}>
      <label className="fe-check order-check-row" htmlFor={name}>
        <input type="checkbox" id={name} name={name} value="true" aria-describedby={`${name}-error`} /> {children}
      </label>
      <p className="fe-field-error" id={`${name}-error`} hidden />
    </div>
  );
}
