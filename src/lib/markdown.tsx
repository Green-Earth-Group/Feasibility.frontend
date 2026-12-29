/**
 * The feasibility report's markdown as React elements, for reading it in the app (the backend's static/js/
 * report_render.js does the same for its pages). The text is written by a language model and edited by reviewers,
 * so none of it becomes HTML: every piece is a React text node, and only these shapes are read:
 *
 *   # to #### headings · paragraphs · "-", "*" and "1." lists · | tables | · --- rules · **bold**, *italic*, `code`
 *   · $$formulas$$ (as plain text) · ![charts](data:image/png;base64,…), and no other image source.
 *
 * Links are shown as their text only; the report's own chart images are base64 data URIs (img-src 'self' data:).
 */
import type { ReactNode } from "react";

const IMAGE_SRC = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;

/** TeX as the reports write it, as readable text (report_render.js texToText). */
export function texToText(tex: string): string {
  return tex
    .replace(/\\left|\\right/g, "")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\exp/g, "exp")
    .replace(/\\ln/g, "ln")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\,|\\;|\\!/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Bold, italic, code and links (as text) within one line or paragraph. */
export function inline(text: string, keyBase = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  // Links keep their label only; inline $…$ maths reads as text.
  const plain = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\$([^$\n]+)\$/g, (_, t: string) => texToText(t));
  const re = /(\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*(\S(?:[\s\S]*?\S)?)\*|`([^`]+)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(plain))) {
    if (m.index > last) out.push(plain.slice(last, m.index));
    const key = `${keyBase}-${k++}`;
    if (m[2] !== undefined)
      out.push(
        <strong key={key}>
          <em>{m[2]}</em>
        </strong>,
      );
    else if (m[3] !== undefined) out.push(<strong key={key}>{inline(m[3], key)}</strong>);
    else if (m[4] !== undefined) out.push(<strong key={key}>{inline(m[4], key)}</strong>);
    else if (m[5] !== undefined) out.push(<em key={key}>{m[5]}</em>);
    else if (m[6] !== undefined) out.push(<code key={key}>{m[6]}</code>);
    last = re.lastIndex;
  }
  if (last < plain.length) out.push(plain.slice(last));
  return out;
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

const isTableSep = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** Markdown to blocks. `images={false}` leaves pictures and their captions out, for a page that draws its own charts. */
// A figure in a table cell: "1,234.5", "-12", "60.2%", "+3 ha", or empty.
const NUMBER = /^$|^[+\-−–]?[\d,.]+\s*(%|ha|°|mm|t|tCO₂e|tCO2e)?$/;

export function Markdown({ source, images = true, top = 2 }: { source: string; images?: boolean; /** The level "#" becomes, to sit under the page's own headings. */ top?: 2 | 3 | 4 }) {
  const text = String(source ?? "")
    .replace(/\r\n?/g, "\n")
    // Report tokens the backend writes for its own pages (figures, links, page breaks): not read here.
    .replace(/\{\{link:[^{}\s]+\}\}([^{}\n]*?)\{\{\/link\}\}/g, "$1")
    .replace(/\{\{[^{}\n]*\}\}/g, "");
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const next = () => `b${key++}`;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // $$ formula $$ (one or more lines)
    if (trimmed.startsWith("$$")) {
      let body = trimmed.slice(2);
      while (!body.includes("$$") && i + 1 < lines.length) body += ` ${lines[++i].trim()}`;
      i++;
      blocks.push(
        <p key={next()} className="md-formula">
          {texToText(body.replace(/\$\$/g, ""))}
        </p>,
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = Math.min(heading[1].length - 1 + top, 6);
      const content = inline(heading[2].replace(/\s+#+\s*$/, ""), `h${key}`);
      const k = next();
      blocks.push(
        level === 2 ? (
          <h2 key={k} className="md-h">{content}</h2>
        ) : level === 3 ? (
          <h3 key={k} className="md-h">{content}</h3>
        ) : level === 4 ? (
          <h4 key={k} className="md-h">{content}</h4>
        ) : level === 5 ? (
          <h5 key={k} className="md-h">{content}</h5>
        ) : (
          <h6 key={k} className="md-h">{content}</h6>
        ),
      );
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={next()} className="md-rule" />);
      i++;
      continue;
    }

    const image = /^!\[([^\]]*)\]\(([^)]*)\)\s*$/.exec(trimmed);
    if (image) {
      const src = image[2].trim();
      if (!images) {
        // Left out, with the caption that describes it ("*Figure: …*"), when the page draws its own charts.
        i++;
        while (i < lines.length && !lines[i].trim()) i++;
        if (i < lines.length && /^[*_]*(Figure|Chart)\b/i.test(lines[i].trim())) i++;
        continue;
      }
      if (IMAGE_SRC.test(src)) {
        blocks.push(
          <figure key={next()} className="md-figure">
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URI written into the report */}
            <img src={src.replace(/\s+/g, "")} alt={image[1]} />
            {image[1] && <figcaption>{image[1]}</figcaption>}
          </figure>,
        );
      } else if (image[1]) {
        blocks.push(
          <p key={next()} className="md-missing">
            {image[1]}: shown in the PDF.
          </p>,
        );
      }
      i++;
      continue;
    }

    // Table: a header row, a separator, then rows.
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|")) rows.push(cells(lines[i++]));
      // A column of figures lines up on the right.
      const numeric = head.map((_, c) => rows.some((r) => (r[c] ?? "").trim()) && rows.every((r) => NUMBER.test((r[c] ?? "").replace(/\*/g, "").trim())));
      const k = next();
      blocks.push(
        <div key={k} className="md-table-wrap">
          <table className="md-table">
            {head.some(Boolean) && (
              <thead>
                <tr>
                  {head.map((h, c) => (
                    <th key={c} scope="col" className={numeric[c] ? "is-num" : undefined}>
                      {inline(h, `${k}h${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {head.map((_, c) => (
                    <td key={c} className={numeric[c] ? "is-num" : undefined}>
                      {inline(r[c] ?? "", `${k}r${ri}c${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Lists (one level; indented items join their list).
    const bullet = /^\s*[-*+]\s+(.*)$/;
    const ordered = /^\s*\d+[.)]\s+(.*)$/;
    if (bullet.test(line) || ordered.test(line)) {
      const isOrdered = ordered.test(line) && !bullet.test(line);
      const pattern = isOrdered ? ordered : bullet;
      const items: string[] = [];
      while (i < lines.length && pattern.test(lines[i])) {
        let item = pattern.exec(lines[i])![1];
        i++;
        // A wrapped item continues on indented lines.
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !bullet.test(lines[i]) && !ordered.test(lines[i])) item += ` ${lines[i++].trim()}`;
        items.push(item);
      }
      const k = next();
      const children = items.map((it, n) => <li key={n}>{inline(it, `${k}-${n}`)}</li>);
      blocks.push(isOrdered ? <ol key={k} className="md-list">{children}</ol> : <ul key={k} className="md-list">{children}</ul>);
      continue;
    }

    // A paragraph: lines up to a blank line or another block.
    const para: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|[-*+]\s|\d+[.)]\s|\$\$|!\[|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim()) &&
      !(lines[i].includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))
    ) {
      para.push(lines[i].trim());
      i++;
    }
    const k = next();
    blocks.push(
      <p key={k} className="md-p">
        {inline(para.join(" "), k)}
      </p>,
    );
  }

  return <div className="md">{blocks}</div>;
}
