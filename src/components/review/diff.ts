/**
 * The review page's word diff (static/js/review_diff.js). The diff itself is the server's (src/engine/report_review
 * diff.py word_diff: [{op: "eq" | "del" | "ins", t: text}]); this only draws it. Removed text is a <del>, added text
 * an <ins>, each with a visually hidden "removed:" or "added:" label, and every number in them outlined (.rv-num).
 * Every piece is a text node: nothing in a diff is ever read as markup.
 */
export interface DiffPiece {
  op: "eq" | "del" | "ins" | string;
  t: string;
}

const NUMBER = /(\d[\d,.]*\d|\d)/g;

function hidden(text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = "rv-sr";
  span.textContent = text;
  return span;
}

function withNumbers(parent: Node, text: string) {
  let last = 0;
  text.replace(NUMBER, (match: string, _group: string, offset: number) => {
    if (offset > last) parent.appendChild(document.createTextNode(text.slice(last, offset)));
    const num = document.createElement("span");
    num.className = "rv-num";
    num.textContent = match;
    parent.appendChild(num);
    last = offset + match.length;
    return match;
  });
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

/** Draw `diff` into `container` (its children are replaced). Returns the container. */
export function renderDiff<T extends Element>(container: T, diff: unknown): T {
  container.replaceChildren();
  container.classList.add("rv-diff");
  (Array.isArray(diff) ? diff : []).forEach((piece: Partial<DiffPiece> | null) => {
    const text = piece && typeof piece.t === "string" ? piece.t : "";
    if (!text) return;
    if (piece!.op === "del" || piece!.op === "ins") {
      const mark = document.createElement(piece!.op);
      mark.appendChild(hidden(piece!.op === "del" ? "removed: " : "added: "));
      withNumbers(mark, text);
      container.appendChild(mark);
    } else {
      container.appendChild(document.createTextNode(text));
    }
  });
  return container;
}

/** A before → after pair without a server diff (a whole paragraph added or removed). */
export function pairDiff<T extends Element>(container: T, before?: string, after?: string): T {
  const diff: DiffPiece[] = [];
  if (before) diff.push({ op: "del", t: before });
  if (before && after) diff.push({ op: "eq", t: " " });
  if (after) diff.push({ op: "ins", t: after });
  return renderDiff(container, diff);
}
