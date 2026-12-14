import type { HTMLElement } from "node-html-parser";

/** The New Project form's method check override (admins only, while the check applies to created projects). */
export interface MethodOverrideSettings {
  methods: Array<{ key: string; label: string }>;
  unstudied: string[];
  noteMin: number;
}

/** The override's settings, from the backend's own rendered modal (admins only, while the method check applies). */
export function readMethodOverride(root: HTMLElement): MethodOverrideSettings | null {
  const box = root.querySelector("#methodOverride");
  if (!box) return null;
  const hint = box.querySelector("#methodOverrideHint")?.textContent.replace(/\s+/g, " ") ?? "";
  const listed = /studies \((.*?)\) is refused/.exec(hint)?.[1] ?? "";
  return {
    methods: box.querySelectorAll("#forceMethod option").map((o) => ({ key: o.getAttribute("value") ?? "", label: o.textContent.trim() })),
    unstudied: listed ? listed.split(", ") : [],
    noteMin: Number(box.querySelector("#forceMethodOn")?.getAttribute("data-note-min")) || 10,
  };
}
