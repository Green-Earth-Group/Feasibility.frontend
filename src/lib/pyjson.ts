/**
 * JSON as the backend writes it into its pages: Python's json.dumps allows NaN, Infinity and -Infinity, which the
 * original pages read as JavaScript literals (window.PROJECT_DATA = {...}), so a missing value shows there as
 * "NaN°C". JSON.parse rejects them: they are swapped for marker strings outside strings, then turned back into the
 * same numbers, so this app shows exactly what the original does.
 */
const MARK = "\u0000pyjson:";
const VALUES: Record<string, number> = { NaN: NaN, Infinity: Infinity, "-Infinity": -Infinity };

export function parsePyJson<T = unknown>(text: string): T {
  let out = "";
  let i = 0;
  let marked = false;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const m = /^-?Infinity|^NaN/.exec(text.slice(i, i + 9));
    if (m) {
      out += JSON.stringify(MARK + m[0]);
      marked = true;
      i += m[0].length;
      continue;
    }
    out += c;
    i++;
  }
  if (!marked) return JSON.parse(out) as T;
  return JSON.parse(out, (_k, v) => (typeof v === "string" && v.startsWith(MARK) ? VALUES[v.slice(MARK.length)] : v)) as T;
}
