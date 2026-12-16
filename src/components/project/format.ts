/** Formats shared by the project page (static/js/project_detail.js and the result renderers). */
export function fmtHa(n: unknown): string {
  if (n == null || isNaN(Number(n))) return "—";
  return `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })} ha`;
}

export function fmtDate(str?: string | null): string {
  if (!str) return "—";
  const d = new Date(str);
  return isNaN(d.getTime()) ? "Invalid Date" : d.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}

export function esc(s: unknown): string {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

export function num(x: unknown): number | null {
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  if (typeof x === "string" && x.trim() !== "") {
    const n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
export const list = <T = unknown>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
export const obj = (x: unknown): Record<string, any> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, any>) : {}); // eslint-disable-line @typescript-eslint/no-explicit-any

/** x rounded as the report rounds it (Python's round(): an exact tie goes to the even digit). */
export function roundLikeReport(x: number, dp: number): number {
  const scale = Math.pow(10, dp);
  if (!Number.isFinite(x) || Math.abs(x) * scale >= 9e15) return x;
  const digits = Math.abs(x).toFixed(100);
  const cut = digits.indexOf(".") + 1 + dp;
  const kept = digits.slice(0, cut).replace(".", "");
  const rest = digits.slice(cut);
  const tie = rest[0] === "5" && !/[1-9]/.test(rest.slice(1));
  const up = tie ? Number(kept[kept.length - 1]) % 2 === 1 : rest[0] >= "5";
  const n = (Number(kept) + (up ? 1 : 0)) / scale;
  return (x < 0 ? -n : n) || 0;
}

export function fmtNum(x: unknown, dp = 0): string {
  const n = num(x);
  if (n == null) return "—";
  return esc(roundLikeReport(n, dp).toLocaleString("en", { maximumFractionDigits: dp }));
}
export const fmtPct01 = (x: unknown) => {
  const n = num(x);
  return n == null ? "—" : `${fmtNum(n * 100)}%`;
};
export const plural = (n: number, one: string, many?: string) => `${fmtNum(n)} ${n === 1 ? one : many || `${one}s`}`;
export const humanise = (s: unknown) => esc(String(s == null ? "" : s).replace(/_/g, " "));
