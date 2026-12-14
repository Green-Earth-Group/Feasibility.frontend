"use client";

import { useEffect, useRef, useState } from "react";
import { Stylesheets } from "@/components/layout/Stylesheets";
import { EMPTY_HTML, arrange, buildReport, setTocPages, tocEntries, type PrintData } from "@/components/review/print";

/**
 * /project/{id}/print (templates/report_print.html): the standalone, print-ready report. The document is built in
 * the browser after mount, as the original's inline script built it, from the project the backend rendered into
 * its page. ?mode=pdf (the headless renderer's) hides the toolbar, skips the print dialog and sets
 * window.__REPORT_READY__ once images and fonts are in; window.ReportToc is there for the renderer too.
 *
 * The backend's PDF renderer (src/engine/report_generator/pdf_renderer.py) prints the backend's own
 * /project/{id}/print, never this page: this one is for the browser.
 */
declare global {
  interface Window {
    __REPORT_READY__?: boolean;
    ReportToc?: { entries(): unknown[]; setPages(pages: Record<string, unknown>): number };
  }
}

export function ReportPrintPage({ data, pdfMode, now }: { data: PrintData; pdfMode: boolean; now?: Date }) {
  const docRef = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const doc = docRef.current;
    if (!doc) return;
    const built = buildReport(data, now);
    if (built.empty) {
      doc.innerHTML = EMPTY_HTML;
      setEmpty(true);
      if (pdfMode) window.__REPORT_READY__ = true;
      return;
    }
    doc.innerHTML = built.html;

    // The footer's project name (and an admin copy's header): the original added a <style>; this app's CSP allows
    // no inline style, so the rules go in a constructed sheet.
    let sheet: CSSStyleSheet | null = null;
    try {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(built.rules);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } catch {
      sheet = null;
    }

    const reportBody = doc.querySelector(".report-body");
    if (reportBody) arrange(reportBody);

    window.ReportToc = {
      entries: () => tocEntries(built.toc),
      setPages: (pages) => setTocPages(document, pages),
    };
    document.title = built.title;

    const imagesReady = () => Promise.all(Array.from(doc.querySelectorAll("img")).map((img) => (img.complete && img.naturalWidth)
      ? Promise.resolve()
      : new Promise<void>((res) => { img.onload = img.onerror = () => res(); })));

    let printTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const autoPrint = () => void imagesReady().then(() => { if (!cancelled) printTimer = setTimeout(() => window.print(), 300); });
    if (pdfMode) {
      void Promise.all([imagesReady(), document.fonts ? document.fonts.ready : Promise.resolve()]).then(() => { window.__REPORT_READY__ = true; });
    } else if (document.readyState === "complete") {
      autoPrint();
    } else {
      window.addEventListener("load", autoPrint, { once: true });
    }
    return () => {
      cancelled = true;
      clearTimeout(printTimer);
      window.removeEventListener("load", autoPrint);
      if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
      delete window.ReportToc;
    };
  }, [data, pdfMode, now]);

  return (
    <>
      <Stylesheets sheets={["reportPrintInline", "reportRender", "reportPrintPorted"]} />
      <div className={pdfMode || empty ? "rp-bar rp-bar-off" : "rp-bar"}>
        <span>If the print dialog didn&apos;t open,</span>
        <button id="rpPrintBtn" type="button" onClick={() => window.print()}>Download / Print PDF</button>
      </div>

      <div id="rpDoc" ref={docRef}></div>
    </>
  );
}
