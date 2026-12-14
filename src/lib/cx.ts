/** Joins class names, skipping falsy ones: cx("fe-btn", block && "fe-btn-block"). */
export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(" ");
}
