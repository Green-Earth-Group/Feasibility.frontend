"use client";

import { useRef, useState, type DragEvent } from "react";
import { cx } from "@/lib/cx";
import { FieldError } from "./OrderFields";

/**
 * The boundary file's field (templates/order_intake.html data-field="kml_file"): a drop zone with a hidden file
 * input, "Choose file", the chosen file's name and size, and the check's line (a live region). The form owns the
 * check (onFile) and passes the line back.
 */
export interface BoundaryDropProps {
  label: string;
  hint: string;
  msg: string;
  msgExtension: string;
  msgSize: string;
  maxBytes: number;
  serverDecides: boolean;
  /** The short step 1 shows the upload icon. */
  icon: boolean;
  status: string;
  check: { text: string; tone: "" | "ok" | "bad" };
  error?: string;
  onFile: (file: File | null) => void;
}

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

export function BoundaryDrop(props: BoundaryDropProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const described = "kml_file-hint kmlStatus kmlCheck kml_file-error";
  const invalid = !!props.error || props.check.tone === "bad";
  // A refusal already on the check line is not said twice (onStatusLine).
  const errorShown = props.error && !(props.check.tone === "bad" && props.check.text === props.error) ? props.error : "";

  return (
    <div
      className="fe-field"
      data-field="kml_file"
      data-msg={props.msg}
      data-msg-extension={props.msgExtension}
      data-msg-size={props.msgSize}
      data-server-decides={props.serverDecides ? "" : undefined}
    >
      <label htmlFor="kml_file">Project boundary (KML or KMZ)</label>
      <p className="order-hint" id="kml_file-hint">
        {props.hint}
      </p>
      <div
        className={cx("order-drop", props.status && "has-file", over && "is-dragover", invalid && "is-invalid")}
        id="kmlDrop"
        onDragEnter={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDragEnd={() => setOver(false)}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (!file || !input.current) return;
          try {
            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.current.files = transfer.files;
          } catch {
            input.current.files = e.dataTransfer.files;
          }
          props.onFile(file);
        }}
      >
        <input
          ref={input}
          type="file"
          id="kml_file"
          name="kml_file"
          className="fe-visually-hidden"
          accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"
          required
          tabIndex={-1}
          data-max-bytes={props.maxBytes}
          aria-describedby={described}
          aria-invalid={invalid ? true : undefined}
          onChange={(e) => props.onFile(e.target.files?.[0] ?? null)}
        />
        {props.icon && (
          <svg className="order-drop-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" aria-hidden="true" focusable="false">
            <path
              d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        <p className="order-drop-text">Drag the file here, or</p>
        {/* The original marks the button that holds the focus invalid too (order_intake.js setError). */}
        {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
        <button
          type="button"
          className="fe-btn fe-btn-outline"
          id="kmlChoose"
          aria-describedby={described}
          aria-invalid={invalid ? true : undefined}
          onClick={() => input.current?.click()}
        >
          {props.status ? "Choose another file" : "Choose file"}
        </button>
        <p className="order-file" id="kmlStatus">
          {props.status}
        </p>
        <p className={cx("order-check", props.check.tone && `is-${props.check.tone}`)} id="kmlCheck" aria-live="polite">
          {props.check.text}
        </p>
      </div>
      <FieldError name="kml_file" message={errorShown} />
    </div>
  );
}
